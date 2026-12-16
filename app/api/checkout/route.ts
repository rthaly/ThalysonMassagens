// app/api/checkout/route.ts
//
// POST /api/checkout — cria a preferência do Checkout Pro do Mercado
// Pago para um agendamento e devolve o `init_point`: o navegador
// redireciona para lá e a cliente paga DENTRO do checkout do Mercado
// Pago (Pix, cartão à vista ou parcelado, saldo — tudo lá dentro).
// Nada de formulário de cartão no site, nada de QR Pix no site.
//
// Dois tipos de compra, mesmo mecanismo:
//   - avulsa: cobra SÓ o sinal (R$ 40) ou o TOTAL, se a cliente pagar tudo; resto depois da sessão.
//   - plano (monthly/pack2/pack4/pack6): cobra o TOTAL do plano, pago de
//     uma vez. O mensal NÃO é assinatura recorrente — é pago mês a mês,
//     uma compra por mês, sem cobrança automática.
//
// O servidor calcula TUDO: sessão, plano, total, sinal e resto. Nenhum
// valor vindo do cliente é confiável — mandar `valor`/`total` no corpo é
// erro 400. O slot da 1ª sessão é revalidado na agenda real
// (readPublicBusy + freeSlots) antes de criar a preferência — se ocupado,
// 409 e nenhuma preferência é gerada.
//
// O pagamento aprovado chega pelo webhook (POST
// /api/webhook/mercadopago), que lê a reserva do `metadata` do
// pagamento (herdado da preferência) e cria o agendamento. O slot só
// trava depois do pagamento aprovado.
//
// Regras (não mudam):
//   - sessões: classica R$ 180 (60 min), sensitiva R$ 250 (80 min),
//     completa R$ 390 (80 min), aparo_solo R$ 130 (45 min)
//   - cupom RELAX25 = −R$ 25 nas 4 sessões, válido até 30/12/2026 —
//     NÃO vale para planos (já têm desconto)
//   - avulsa: sinal = min(40, total com desconto) ou total integral (pagamento='total'); resto = total − sinal
//   - plano: sinal = total (pagamento integral); resto = 0
//   - horários 09h–22h, de hora em hora; agenda com até 14 dias de
//     antecedência (mesma janela de lib/slots.ts)

import { NextResponse } from 'next/server'
import { CUPONS_ATIVOS, PLANOS, SESSOES_CATALOGO, SITE_URL_PUBLIC, isPlanoId, precoPlano, type PlanoId } from '@/lib/pricing'
import { addDays, freeSlots, isValidDate, spNow } from '@/lib/slots'
import { readPublicBusy } from '@/lib/calendar'
import { digits } from '@/lib/gestao-inteligente'
import { ipDaRequisicao, rateLimited } from '@/lib/rate-limit'
import {
  MercadoPagoError,
  criarPreferenciaCheckoutPro,
  emailSinteticoPagador,
  mercadoPagoConfigurado,
} from '@/lib/mercadopago'

export const dynamic = 'force-dynamic'

const CUPOM_DESCONTO = 25
const CUPOM_VALIDADE = '2026-12-30' // último dia em que RELAX25 vale
const SINAL_MAXIMO = 40
const HORA_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
// Chaves que NUNCA podem vir no corpo: dado de cartão no nosso servidor
// é rejeição imediata, não ignorância silenciosa. O Checkout Pro não
// usa token — se um cliente desatualizado mandar um, também é erro.
const CAMPOS_CARTAO_PROIBIDOS = [
  'cardToken',
  'cardNumber',
  'card_number',
  'numeroCartao',
  'cardholderNumber',
  'securityCode',
  'security_code',
  'cvv',
  'cvc',
  'expirationDate',
  'expirationMonth',
  'expirationYear',
  'cardExpirationMonth',
  'cardExpirationYear',
  'cardExpiry',
]
// Valor vindo do cliente: rejeitado, não ignorado — o servidor calcula.
const CAMPOS_VALOR_PROIBIDOS = ['valor', 'total', 'transaction_amount', 'transactionAmount', 'amount']

type SessaoCatalogo = (typeof SESSOES_CATALOGO)[number]

// Mesmo modelo de app/api/remarcar/route.ts (normZap): o painel grava o
// whatsapp só com dígitos e sem o 55; o cliente pode vir com 55.
function normZap(v: string): string {
  const d = digits(v)
  return d.startsWith('55') && d.length > 11 ? d.slice(2) : d
}

// isValidDate de lib/slots.ts aceita datas inexistentes (ex.: 2026-02-30,
// que o Date do JS rola para 02/03). Aqui a checagem é estrita.
function dataValida(data: string): boolean {
  if (!DATA_RE.test(data) || !isValidDate(data)) return false
  const [ano, mes, dia] = data.split('-').map(Number)
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

function erro(mensagem: string, status: number): NextResponse {
  return NextResponse.json({ erro: mensagem }, { status })
}

export async function POST(request: Request): Promise<NextResponse> {
  // Sem limite, um script gerava Pix em massa (spam no Mercado Pago e na
  // agenda). 10 checkouts/10min por IP é folga para um cliente de verdade.
  if (rateLimited(`checkout:${ipDaRequisicao(request)}`, 10, 10 * 60_000)) {
    return erro('muitas tentativas, aguarde alguns minutos', 429)
  }
  let body: unknown
  try {
    body = (await request.json()) as unknown
  } catch {
    return erro('informe a sessão, a data, a hora e o nome', 400)
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return erro('informe a sessão, a data, a hora e o nome', 400)
  }
  const b = body as Record<string, unknown>

  // 0. Tripwire de segurança: dado de cartão ou valor no corpo é erro.
  for (const campo of CAMPOS_CARTAO_PROIBIDOS) {
    if (typeof b[campo] === 'string' && (b[campo] as string).trim() !== '') {
      return erro('os dados do cartão não podem passar pelo servidor', 400)
    }
  }
  for (const campo of CAMPOS_VALOR_PROIBIDOS) {
    if (typeof b[campo] === 'number' || (typeof b[campo] === 'string' && (b[campo] as string).trim() !== '')) {
      return erro('o valor é calculado no servidor, não envie valor no checkout', 400)
    }
  }

  // 1. Sessão — só o slug do catálogo vale; preço e duração vêm de lá.
  const sessao = typeof b.sessao === 'string' ? b.sessao : ''
  const item: SessaoCatalogo | undefined = SESSOES_CATALOGO.find((s) => s.slug === sessao)
  if (!item) return erro('sessão inválida', 400)

  // 2. Data — hoje ou depois (no relógio de São Paulo), até 14 dias.
  const data = typeof b.data === 'string' ? b.data : ''
  if (!dataValida(data)) return erro('data inválida', 400)
  const hoje = spNow().date
  if (data < hoje) return erro('escolha uma data de hoje em diante', 400)
  if (data > addDays(hoje, 13)) return erro('agendamos com até 14 dias de antecedência', 400)

  // 3. Hora — 09:00 às 22:00, de hora em hora (os slots são horários).
  //    A sessão pode terminar depois das 22h (início às 22h termina 23h ou 23h20);
  //    quem decide os horários livres é o freeSlots adiante — aqui só entra o formato e a faixa.
  const hora = typeof b.hora === 'string' ? b.hora : ''
  if (!HORA_RE.test(hora)) return erro('hora inválida', 400)
  const [horaH, horaM] = hora.split(':').map(Number)
  if (horaH < 9 || horaH > 22 || horaM !== 0) {
    return erro('os horários são de hora em hora, das 9h às 22h', 400)
  }

  // 4. Nome (obrigatório) e WhatsApp (OPCIONAL — vazio passa; preenchido
  //    tem que ser válido com DDD. Sem número, o atendimento nasce marcado
  //    como sem contato no painel — nunca se inventa número).
  const nome = typeof b.nome === 'string' ? b.nome.trim().slice(0, 100) : ''
  if (nome.length < 2) return erro('informe o seu nome', 400)
  const zap = typeof b.whatsapp === 'string' ? normZap(b.whatsapp) : ''
  if (zap !== '' && (zap.length < 10 || zap.length > 11)) return erro('informe um whatsapp válido com DDD', 400)

  // 5. Plano — opcional; só para as 3 sessões de massagem (nunca aparo)
  //    e nunca junto com cupom (planos já têm desconto).
  const planoBruto = typeof b.plano === 'string' ? b.plano.trim() : ''
  let plano: PlanoId | null = null
  if (planoBruto !== '') {
    if (!isPlanoId(planoBruto)) return erro('plano inválido', 400)
    if (sessao === 'aparo_solo') return erro('o aparo não tem plano', 400)
    plano = planoBruto
  }

  // 6. Cupom — opcional; inválido ou fora da validade é erro, não silêncio
  //    (o cliente digitou esperando desconto — não dá para ignorar).
  //    Não vale para planos.
  const cupomBruto = typeof b.cupom === 'string' ? b.cupom.trim().toUpperCase() : ''
  if (plano && cupomBruto !== '') return erro('o cupom não vale para planos', 400)
  let cupom = ''
  let desconto = 0
  if (cupomBruto !== '') {
    const cupons = CUPONS_ATIVOS as readonly string[]
    if (!cupons.includes(cupomBruto)) return erro('cupom inválido', 400)
    if (hoje > CUPOM_VALIDADE) return erro('esse cupom expirou', 400)
    cupom = cupomBruto
    desconto = CUPOM_DESCONTO
  }

  // 7. Valores — calculados no servidor, nunca lidos do cliente.
  //    Avulsa: total com desconto; sinal de R$ 40 e resto depois da sessão, ou total integral quando pagamento='total'.
  //    Plano: total do plano, pago integral (sinal = total, resto 0).
  const precoDoPlano = plano ? precoPlano(plano, item.slug) : null
  if (plano && precoDoPlano === null) return erro('plano inválido para esta sessão', 400)
  const total = plano ? (precoDoPlano as number) : item.valor - desconto; if (b.pagamento !== undefined && b.pagamento !== 'sinal' && b.pagamento !== 'total') return erro('pagamento inválido', 400); const pagamento: 'sinal' | 'total' = b.pagamento === 'total' ? 'total' : 'sinal'
  const sinal = plano || pagamento === 'total' ? total : Math.min(SINAL_MAXIMO, total)
  const resto = total - sinal

  // 8. Sem token, checkout indisponível — antes de tocar na agenda.
  if (!mercadoPagoConfigurado()) {
    return erro('checkout indisponível no momento, tenta de novo em instantes', 503)
  }

  // 9. Revalida o slot na agenda real. Se o Google não responder, não dá
  //    para garantir que o horário está livre — 503 em vez de criar uma
  //    preferência para um horário que pode estar ocupado.
  const inicioDia = new Date(`${data}T00:00:00-03:00`)
  const fimDia = new Date(inicioDia.getTime() + 24 * 60 * 60_000)
  const busy = await readPublicBusy(inicioDia, fimDia)
  if (busy === null) {
    return erro('não consegui conferir a agenda agora, tenta de novo em instantes', 503)
  }
  const livres = freeSlots(data, item.duracao, false, busy)
  if (!livres.includes(hora)) {
    return erro('esse horário não está mais livre', 409)
  }

  // 10. Cria a preferência do Checkout Pro. Os dados da reserva vão no
  //     metadata (tudo string) e no external_reference — o pagamento
  //     criado a partir da preferência herda os dois, e é daí que o
  //     webhook lê quando o pagamento for aprovado; nada fica só no
  //     navegador. Plano: o metadata carrega o plano (id, nome, nº de
  //     sessões) para o webhook registrar a compra como plano no
  //     atendimento.
  const dataBR = `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`
  const descricao = plano
    ? `${PLANOS[plano].nome} — RLXHJ — ${dataBR} ${hora}`
    : pagamento === 'total' ? `Pagamento integral — RLXHJ — ${dataBR} ${hora}` : `Sinal — RLXHJ — ${dataBR} ${hora}`
  const externalReference = plano
    ? `relaxarhoje-plano-${plano}-${item.slug}-${data.replace(/-/g, '')}-${hora.replace(':', '')}`
    : `relaxarhoje-${item.slug}-${data.replace(/-/g, '')}-${hora.replace(':', '')}`
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || SITE_URL_PUBLIC).replace(/\/$/, '')
  const notificationUrl =
    process.env.MP_NOTIFICATION_URL?.trim() || `${baseUrl}/api/webhook/mercadopago`
  const metadata = {
    sessao: item.slug,
    data,
    hora,
    nome,
    whatsapp: zap,
    cupom,
    total: String(total),
    sinal: String(sinal),
    duracaoMin: String(item.duracao),
    plano: plano ?? '',
    planoNome: plano ? PLANOS[plano].nome : '',
    sessoesPlano: plano ? String(PLANOS[plano].sessoes) : '',
  }
  const payerFirstName = nome.split(/\s+/)[0] ?? nome

  try {
    const preferencia = await criarPreferenciaCheckoutPro({
      valorCobrado: sinal,
      titulo: descricao,
      descricao,
      externalReference,
      metadata,
      notificationUrl,
      backUrls: {
        success: `${baseUrl}/?checkout=sucesso`,
        pending: `${baseUrl}/?checkout=pendente`,
        failure: `${baseUrl}/?checkout=erro`,
      },
      payerEmail: emailSinteticoPagador(zap),
      payerFirstName,
    })

    return NextResponse.json({
      preferenceId: preferencia.preferenceId,
      initPoint: preferencia.initPoint,
      valorCobrado: sinal,
      total,
      resto,
      plano: plano ?? '',
    })
  } catch (err) {
    if (err instanceof MercadoPagoError) {
      const status = err.status >= 400 && err.status < 600 ? err.status : 502
      return erro(err.message, status)
    }
    console.error('checkout: erro inesperado:', err instanceof Error ? err.message : 'unknown error')
    return erro('não foi possível abrir o checkout agora, tenta de novo em instantes', 502)
  }
}
