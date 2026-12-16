// app/api/webhook/mercadopago/route.ts
//
// POST /api/webhook/mercadopago — recebe a notificação do Mercado Pago
// quando um pagamento muda de status e, se aprovado, cria o agendamento
// pago. Vale para os métodos do Checkout Pro (Pix, cartão de crédito/
// débito e saldo do Mercado Pago): o pagamento chega pelo mesmo caminho
// — aprovado por paymentId, metadata, re-checagem do slot e criação
// idempotente. Boleto não existe no nosso checkout (excluído na
// preferência), então um aprovado assim continua sendo ignorado.
//
// Contrato (o que o Mercado Pago espera desta rota):
//   - 200 = "recebi, não reenvie". Devolvemos 200 para tudo o que já está
//     resolvido: não aprovado, tópico que não é pagamento, pagamento
//     desconhecido, metadata inválida, slot ocupado (ver abaixo).
//   - 500 = "não consegui processar, reenvie depois". Só para falha
//     transitória: Mercado Pago fora do ar, banco fora, ou o SQL
//     supabase/agendamento-pago.sql ainda não rodado. A idempotência é
//     por paymentId (tag [mp:<paymentId>] na obs), então a retentativa
//     nunca duplica o atendimento.
//   - 401 = assinatura x-signature inválida (só quando MP_WEBHOOK_SECRET
//     existe — sem ele, a validação fica desligada, ver abaixo).
//
// Regras de segurança (nunca confie na notificação):
//   1. A notificação só traz o id do pagamento. O status, o método e os
//      dados da reserva são buscados na API (buscarPagamento) e lidos do
//      metadata do pagamento — o corpo da notificação é ignorado.
//   2. A assinatura x-signature é validada com MP_WEBHOOK_SECRET quando
//      a var existe (manifesto oficial do Mercado Pago:
//      `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, HMAC-SHA256
//      em hexadecimal, comparação em tempo constante).
//   3. O slot é re-checado antes de criar o atendimento: entre o checkout
//      e o pagamento, outra pessoa pode ter ocupado o horário. Se ocupado,
//      devolvemos 200 SEM criar o atendimento e logamos para remarcação
//      ou reembolso manual — criar um atendimento duplicado no mesmo
//      horário seria pior do que não criar.
//   4. Metadata inválida (sessão, data, hora, valores) devolve 200, não
//      500: retentar nunca consertaria os dados e o Mercado Pago ficaria
//      reenviando para sempre.
//
// GET existe só para checar no navegador se a URL está no ar (não faz nada).

import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { MercadoPagoError, buscarPagamento, type PagamentoBuscado } from '@/lib/mercadopago'
import { CUPONS_ATIVOS, PLANOS, SESSOES_CATALOGO, isPlanoId, precoPlano, type PlanoId } from '@/lib/pricing'
import { freeSlots, isValidDate } from '@/lib/slots'
import { readPublicBusy } from '@/lib/calendar'
import { criarAgendamentoPago, type CriarAgendamentoPagoInput } from '@/lib/agendamento-pago'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const HORA_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

// ---------------------------------------------------------------------------
// Assinatura x-signature (doc oficial do Mercado Pago)
// ---------------------------------------------------------------------------

function assinaturaValida(
  request: Request,
  secret: string,
  dataId: string | null,
): boolean {
  const xSignature = request.headers.get('x-signature') ?? ''
  const xRequestId = request.headers.get('x-request-id') ?? ''
  const partes: Record<string, string> = {}
  for (const parte of xSignature.split(',')) {
    const eq = parte.indexOf('=')
    if (eq > 0) partes[parte.slice(0, eq).trim()] = parte.slice(eq + 1).trim()
  }
  const ts = partes.ts ?? ''
  const v1 = partes.v1 ?? ''
  if (!ts || !v1) return false

  // Trechos que faltam saem do manifesto (regra da doc oficial).
  const manifestParts: string[] = []
  if (dataId) manifestParts.push(`id:${dataId.toLowerCase()}`)
  if (xRequestId) manifestParts.push(`request-id:${xRequestId}`)
  manifestParts.push(`ts:${ts}`)
  const manifest = `${manifestParts.join(';')};`

  const esperado = crypto.createHmac('sha256', secret).update(manifest).digest('hex')
  if (esperado.length !== v1.length) return false
  return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(v1))
}

// ---------------------------------------------------------------------------
// Extração do id + metadata
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function extrairPaymentId(url: URL, body: unknown): string | null {
  const daQuery = url.searchParams.get('data.id') ?? url.searchParams.get('id')
  if (daQuery) return daQuery
  if (isRecord(body)) {
    if (isRecord(body.data) && typeof body.data.id !== 'undefined') return String(body.data.id)
    if (typeof body.id !== 'undefined') return String(body.id)
  }
  return null
}

function extrairTopico(url: URL, body: unknown): string | null {
  const daQuery = url.searchParams.get('type') ?? url.searchParams.get('topic')
  if (daQuery) return daQuery
  if (isRecord(body) && typeof body.type === 'string') return body.type
  if (isRecord(body) && typeof body.topic === 'string') return body.topic
  return null
}

function dataValida(data: string): boolean {
  if (!DATA_RE.test(data) || !isValidDate(data)) return false
  const [ano, mes, dia] = data.split('-').map(Number)
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

// Valida o metadata do pagamento ANTES de chamar criarAgendamentoPago.
// Metadata ruim é erro permanente (200 + log), não transitório (500).
// Plano: o total é RECALCULADO no servidor (nunca confia no metadata) e
// o sinal tem que ser o total (plano paga integral, sem resto). Cupom com
// plano é inválido — o checkout já rejeita, aqui é a segunda trava.
function metadataParaAgendamento(
  metadata: Record<string, string>,
  paymentId: string,
): CriarAgendamentoPagoInput | null {
  const item = SESSOES_CATALOGO.find((s) => s.slug === metadata.sessao)
  if (!item) return null
  if (!dataValida(metadata.data ?? '')) return null
  if (!HORA_RE.test(metadata.hora ?? '')) return null
  const nome = (metadata.nome ?? '').trim()
  if (nome.length < 2) return null
  // WhatsApp OPCIONAL: vazio passa (o atendimento nasce sem contato);
  // preenchido tem que ser válido com DDD.
  const zap = (metadata.whatsapp ?? '').replace(/\D/g, '')
  if (zap !== '' && (zap.length < 10 || zap.length > 11)) return null
  const total = Number(metadata.total)
  const sinal = Number(metadata.sinal)
  const duracaoMin = Number(metadata.duracaoMin)
  if (!Number.isFinite(total) || total <= 0 || total > 100_000) return null
  if (!Number.isFinite(sinal) || sinal < 0 || sinal > total) return null
  if (!Number.isInteger(duracaoMin) || duracaoMin < 15 || duracaoMin > 180) return null
  if (!PAYMENT_ID_RE.test(paymentId)) return null

  let plano: PlanoId | null = null
  const planoBruto = (metadata.plano ?? '').trim()
  const cupom = (metadata.cupom ?? '').trim().toUpperCase()
  if (planoBruto !== '') {
    if (!isPlanoId(planoBruto)) return null
    if (item.slug === 'aparo_solo') return null
    if (cupom !== '') return null
    const esperado = precoPlano(planoBruto, item.slug)
    if (esperado === null || total !== esperado || sinal !== total) return null
    if (duracaoMin !== item.duracao) return null
    plano = planoBruto
  } else {
    // Avulsa: total, sinal, cupom e duração são RECALCULADOS do catálogo,
    // nunca aceitos do metadata (auditoria 2026-12-16: antes, total/sinal
    // arbitrários e qualquer cupom passavam, ex. sinal R$ 0). Mesmas
    // regras de app/api/checkout/route.ts: sinal de R$ 40 ou, quando o
    // cliente paga tudo (pagamento='total'), o total integral.
    if (cupom !== '' && !(CUPONS_ATIVOS as readonly string[]).includes(cupom)) return null
    const totalEsperado = item.valor - (cupom === '' ? 0 : 25)
    if (total !== totalEsperado) return null
    if (sinal !== Math.min(40, totalEsperado) && sinal !== totalEsperado) return null
    if (duracaoMin !== item.duracao) return null
  }

  return {
    sessao: item.slug,
    dataISO: metadata.data,
    horaInicio: metadata.hora,
    duracaoMin,
    nome,
    whatsapp: zap,
    cupom: cupom !== '' ? cupom : null,
    total,
    sinal,
    paymentId,
    plano,
    planoNome: plano ? PLANOS[plano].nome : undefined,
    sessoesPlano: plano ? PLANOS[plano].sessoes : undefined,
  }
}

// Rótulo do método para o campo pagamento do atendimento (o painel
// mostra o texto como está). Pix avulso continua 'Mercado Pago Pix',
// como antes; cartão leva o nº de parcelas quando parcelado.
function rotuloPagamento(pagamento: PagamentoBuscado): string {
  if (pagamento.paymentMethodId === 'pix') return 'Mercado Pago Pix'
  if (pagamento.paymentTypeId === 'credit_card') {
    const n = pagamento.installments ?? 1
    return n > 1 ? `Mercado Pago Cartão ${n}x` : 'Mercado Pago Cartão'
  }
  if (pagamento.paymentTypeId === 'debit_card' || pagamento.paymentTypeId === 'prepaid_card') {
    return 'Mercado Pago Cartão'
  }
  return 'Mercado Pago'
}

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ ok: true, webhook: 'mercadopago' })
}

export async function POST(request: Request): Promise<NextResponse> {
  const url = new URL(request.url)

  let body: unknown = null
  try {
    body = (await request.json()) as unknown
  } catch {
    body = null // notificação sem corpo: o id pode estar só na query
  }

  const paymentId = extrairPaymentId(url, body)

  // 1. Assinatura — só quando o segredo existe. Sem MP_WEBHOOK_SECRET, a
  //    validação fica DESLIGADA (ver RELATORIO-MP.md): qualquer um que
  //    descubra a URL pode postar aqui, mas sem o pagamento aprovado na
  //    API do Mercado Pago nada é criado — o pior caso é log poluído.
  const secret = process.env.MP_WEBHOOK_SECRET?.trim()
  if (secret) {
    if (!assinaturaValida(request, secret, paymentId)) {
      console.error('webhook mercadopago: assinatura x-signature inválida')
      return NextResponse.json({ erro: 'assinatura inválida' }, { status: 401 })
    }
  } else {
    console.warn('webhook mercadopago: MP_WEBHOOK_SECRET ausente — validação de assinatura desligada')
  }

  // 2. Sem id, não há o que buscar — 200 para o Mercado Pago não retentar
  //    uma notificação que nunca vai ficar válida.
  if (!paymentId || !PAYMENT_ID_RE.test(paymentId)) {
    console.warn('webhook mercadopago: notificação sem id de pagamento válido')
    return NextResponse.json({ ok: true, ignorado: 'sem id' })
  }

  // 3. Só o tópico payment interessa (ex.: merchant_order, ponto de
  //    venda etc. chegam aqui também e não são nossos).
  const topico = extrairTopico(url, body)
  if (topico !== null && topico !== 'payment') {
    return NextResponse.json({ ok: true, ignorado: topico })
  }

  // 4. Busca o pagamento na API — nunca confia no corpo da notificação.
  let pagamento: PagamentoBuscado
  try {
    pagamento = await buscarPagamento(paymentId)
  } catch (err) {
    if (err instanceof MercadoPagoError && err.status === 404) {
      // Ping de teste do painel ou id desconhecido: nada a fazer.
      console.warn(`webhook mercadopago: pagamento ${paymentId} não encontrado na API`)
      return NextResponse.json({ ok: true, ignorado: 'não encontrado' })
    }
    // Mercado Pago fora do ar / rede: 500 para ele retentar.
    console.error('webhook mercadopago: falha ao buscar pagamento:', err instanceof Error ? err.message : 'unknown error')
    return NextResponse.json({ erro: 'não foi possível consultar o pagamento' }, { status: 500 })
  }

  // 5. Só pagamento aprovado cria agendamento. Qualquer outro status é
  //    200 sem fazer nada (o GET de status do checkout cobre o polling).
  //    Método: Pix (payment_method_id 'pix'), cartão — payment_type_id
  //    credit_card, debit_card ou prepaid_card — ou saldo do Mercado
  //    Pago ('account_money'). Qualquer outro método (boleto, etc.) é
  //    ignorado: nunca criamos esse tipo de pagamento no checkout, então
  //    um aprovado assim não é nosso.
  if (pagamento.status !== 'approved') {
    return NextResponse.json({ ok: true, status: pagamento.status })
  }
  const tipoCartao = pagamento.paymentTypeId
  const ehPix = pagamento.paymentMethodId === 'pix'
  const ehCartao = tipoCartao === 'credit_card' || tipoCartao === 'debit_card' || tipoCartao === 'prepaid_card'
  const ehSaldoMp = pagamento.paymentMethodId === 'account_money' || tipoCartao === 'account_money'
  if (!ehPix && !ehCartao && !ehSaldoMp) {
    console.warn(`webhook mercadopago: pagamento ${paymentId} aprovado mas com método não aceito (${pagamento.paymentMethodId}/${tipoCartao})`)
    return NextResponse.json({ ok: true, ignorado: 'método não aceito' })
  }

  // 6. Metadata inválida = erro permanente: 200 + log (retentar não ajuda).
  const input = metadataParaAgendamento(pagamento.metadata, pagamento.paymentId)
  if (!input) {
    console.error(`webhook mercadopago: pagamento ${paymentId} aprovado com metadata inválida/incompleta`)
    return NextResponse.json({ ok: true, ignorado: 'metadata inválida' })
  }

  // 6b. O valor realmente pago tem que ser o sinal esperado. Sem esta
  //     checagem, um pagamento aprovado de outro valor com metadata
  //     plausível criaria o agendamento como se o sinal tivesse entrado.
  if (
    pagamento.transactionAmount === null ||
    Math.abs(pagamento.transactionAmount - input.sinal) > 0.005
  ) {
    console.error(
      `webhook mercadopago: pagamento ${paymentId} aprovado com valor ${pagamento.transactionAmount} diferente do sinal esperado ${input.sinal} — não cria agendamento`,
    )
    return NextResponse.json({ ok: true, ignorado: 'valor divergente' })
  }

  // 7. Re-checa o slot: entre o checkout e o pagamento, o horário pode
  //    ter sido ocupado. Sem agenda (busy null), 500 para retentar quando
  //    o Google voltar — o dinheiro já entrou e o atendimento tem que ser
  //    criado. Slot ocupado: 200 + log para remarcação/reembolso manual.
  const inicioDia = new Date(`${input.dataISO}T00:00:00-03:00`)
  const fimDia = new Date(inicioDia.getTime() + 24 * 60 * 60_000)
  const busy = await readPublicBusy(inicioDia, fimDia)
  if (busy === null) {
    console.error(`webhook mercadopago: pagamento ${paymentId} aprovado, mas a agenda não respondeu — retentar`)
    return NextResponse.json({ erro: 'agenda indisponível' }, { status: 500 })
  }
  const livres = freeSlots(input.dataISO, input.duracaoMin, false, busy)
  if (!livres.includes(input.horaInicio)) {
    console.error(
      `webhook mercadopago: pagamento ${paymentId} aprovado, mas o horário ${input.dataISO} ${input.horaInicio} não está mais livre — remarcação/reembolso manual`,
    )
    return NextResponse.json({ ok: true, ignorado: 'horário ocupado' })
  }

  // 8. Cria o atendimento (idempotente por paymentId) + evento no Google.
  //    Erro aqui é transitório (banco fora, SQL não rodado): 500 para o
  //    Mercado Pago retentar. A retentativa não duplica nada.
  try {
    const resultado = await criarAgendamentoPago({ ...input, pagamentoLabel: rotuloPagamento(pagamento) })
    return NextResponse.json({
      ok: true,
      atendimentoId: resultado.atendimentoId,
      gcalEventId: resultado.gcalEventId,
    })
  } catch (err) {
    console.error('webhook mercadopago: criarAgendamentoPago falhou:', err instanceof Error ? err.message : 'unknown error')
    return NextResponse.json({ erro: 'não foi possível registrar o agendamento' }, { status: 500 })
  }
}
