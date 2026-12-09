// app/api/checkout/route.ts
//
// POST /api/checkout — cria o pagamento de um agendamento (Pix ou cartão).
//
// Dois tipos de compra, mesmo mecanismo:
//   - avulsa: cobra SÓ o sinal (R$ 40); resto depois da sessão.
//   - plano (monthly/pack2/pack4/pack6): cobra o TOTAL do plano, pago de
//     uma vez. O mensal NÃO é assinatura recorrente — é pago mês a mês,
//     uma compra por mês, sem cobrança automática.
//
// Dois métodos de pagamento, no mesmo checkout (Checkout Transparente):
//   - pix: QR + copia e cola (como antes).
//   - cartao: crédito (à vista ou parcelado, parcelas REAIS do Mercado
//     Pago) ou débito (à vista). O navegador tokeniza o cartão com o
//     MercadoPago.js oficial (chave pública) e manda SÓ o token — número,
//     CVV e validade NUNCA passam pelo nosso servidor: se vierem no corpo,
//     a requisição é rejeitada antes de qualquer chamada ao MP.
//
// O servidor calcula TUDO: sessão, plano, total, sinal e resto. Nenhum
// valor vindo do cliente é confiável — mandar `valor`/`total` no corpo é
// erro 400. O slot da 1ª sessão é revalidado na agenda real
// (readPublicBusy + freeSlots) antes de criar o pagamento — se ocupado,
// 409 e nenhum pagamento é gerado. A parcela escolhida é revalidada
// contra a API de installments do MP para aquele valor e bandeira —
// parcela inventada é erro 400, antes de cobrar qualquer coisa.
//
// Regras (não mudam):
//   - sessões: classica R$ 180 (60 min), sensitiva R$ 250 (80 min),
//     completa R$ 390 (80 min), aparo_solo R$ 130 (45 min)
//   - cupom RELAX25 = −R$ 25 nas 4 sessões, válido até 30/12/2026 —
//     NÃO vale para planos (já têm desconto)
//   - avulsa: sinal = min(40, total com desconto); resto = total − sinal
//   - plano: sinal = total (pagamento integral); resto = 0
//   - horários 09h–22h, de hora em hora; agenda com até 14 dias de
//     antecedência (mesma janela de lib/slots.ts)

import { NextResponse } from 'next/server'
import { CUPONS_ATIVOS, PLANOS, SESSOES_CATALOGO, SITE_URL_PUBLIC, isPlanoId, precoPlano, type PlanoId } from '@/lib/pricing'
import { addDays, freeSlots, isValidDate, spNow } from '@/lib/slots'
import { readPublicBusy } from '@/lib/calendar'
import { digits } from '@/lib/gestao-inteligente'
import {
  MercadoPagoError,
  buscarMetodoPagamento,
  buscarParcelas,
  criarPagamentoCartao,
  criarPagamentoPix,
  emailSinteticoPix,
  mercadoPagoConfigurado,
  type ParcelaMp,
} from '@/lib/mercadopago'

export const dynamic = 'force-dynamic'

const CUPOM_DESCONTO = 25
const CUPOM_VALIDADE = '2026-12-30' // último dia em que RELAX25 vale
const SINAL_MAXIMO = 40
const QR_VALIDADE_MINUTOS = 30
const HORA_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const METODO_RE = /^[a-z0-9_]{2,32}$/
// CardToken do MercadoPago.js: ~32 caracteres, só letras, dígitos, - e _.
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/
// Chaves que NUNCA podem vir no corpo: dado de cartão no nosso servidor
// é rejeição imediata, não ignorância silenciosa.
const CAMPOS_CARTAO_PROIBIDOS = [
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

// CPF: 11 dígitos + dígitos verificadores (algoritmo oficial). Sem isso,
// um CPF com erro de digitação iria até o MP e voltaria como erro genérico.
function cpfValido(v: string): boolean {
  if (!/^\d{11}$/.test(v)) return false
  if (/^(\d)\1{10}$/.test(v)) return false
  const digitos = v.split('').map(Number)
  for (let pos = 0; pos < 2; pos++) {
    let soma = 0
    for (let i = 0; i < 9 + pos; i++) soma += digitos[i] * (10 + pos - i)
    const resto = (soma * 10) % 11
    if ((resto === 10 ? 0 : resto) !== digitos[9 + pos]) return false
  }
  return true
}

function erro(mensagem: string, status: number): NextResponse {
  return NextResponse.json({ erro: mensagem }, { status })
}

export async function POST(request: Request): Promise<NextResponse> {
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
  //    O token é o único dado de pagamento que o cliente pode mandar.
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

  // 3. Hora — 09:00 às 21:00, de hora em hora (os slots são horários).
  //    O fim da sessão (hora + duração) nunca passa das 22h — quem garante
  //    isso é o freeSlots no passo 6; aqui só entra o formato e a faixa.
  const hora = typeof b.hora === 'string' ? b.hora : ''
  if (!HORA_RE.test(hora)) return erro('hora inválida', 400)
  const [horaH, horaM] = hora.split(':').map(Number)
  if (horaH < 9 || horaH > 21 || horaM !== 0) {
    return erro('os horários são de hora em hora, das 9h às 21h', 400)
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
  //    Avulsa: total com desconto, sinal de R$ 40, resto depois da sessão.
  //    Plano: total do plano, pago integral (sinal = total, resto 0).
  const precoDoPlano = plano ? precoPlano(plano, item.slug) : null
  if (plano && precoDoPlano === null) return erro('plano inválido para esta sessão', 400)
  const total = plano ? (precoDoPlano as number) : item.valor - desconto
  const sinal = plano ? total : Math.min(SINAL_MAXIMO, total)
  const resto = total - sinal

  // 7b. Método — 'pix' (padrão, compatível com os clientes antigos) ou
  //     'cartao'. No cartão, valida o formato de tudo que o cliente manda:
  //     token, bandeira, parcelas, emissor, CPF e nome do titular. A
  //     existência da parcela para este valor/bandeira é validada no
  //     passo 9b, contra a API do MP — nunca contra dado do cliente.
  const metodoBruto = typeof b.metodo === 'string' ? b.metodo.trim() : 'pix'
  if (metodoBruto !== 'pix' && metodoBruto !== 'cartao') return erro('método de pagamento inválido', 400)
  const metodo = metodoBruto as 'pix' | 'cartao'

  let cardToken = ''
  let parcelas = 1
  let paymentMethodId = ''
  let issuerId: number | null = null
  let identificationNumber = ''
  let cardholderName = ''
  if (metodo === 'cartao') {
    cardToken = typeof b.cardToken === 'string' ? b.cardToken.trim() : ''
    if (!TOKEN_RE.test(cardToken)) return erro('token do cartão inválido, preencha o cartão de novo', 400)
    paymentMethodId = typeof b.paymentMethodId === 'string' ? b.paymentMethodId.trim() : ''
    if (!METODO_RE.test(paymentMethodId)) return erro('bandeira do cartão inválida', 400)
    const parcelasBrutas = b.parcelas
    if (typeof parcelasBrutas === 'number' && Number.isInteger(parcelasBrutas)) {
      parcelas = parcelasBrutas
    } else if (typeof parcelasBrutas === 'string' && /^\d{1,2}$/.test(parcelasBrutas.trim())) {
      parcelas = Number(parcelasBrutas.trim())
    } else if (parcelasBrutas !== undefined) {
      return erro('parcelas inválidas', 400)
    }
    if (parcelas < 1 || parcelas > 24) return erro('parcelas inválidas', 400)
    const issuerBruto = b.issuerId
    if (typeof issuerBruto === 'number' && Number.isInteger(issuerBruto)) {
      issuerId = issuerBruto
    } else if (typeof issuerBruto === 'string' && /^\d{1,10}$/.test(issuerBruto.trim())) {
      issuerId = Number(issuerBruto.trim())
    } else if (issuerBruto !== undefined && issuerBruto !== null && issuerBruto !== '') {
      return erro('emissor do cartão inválido', 400)
    }
    const idType = typeof b.identificationType === 'string' ? b.identificationType.trim().toUpperCase() : ''
    if (idType !== 'CPF') return erro('informe o CPF do titular do cartão', 400)
    identificationNumber = typeof b.identificationNumber === 'string' ? b.identificationNumber.replace(/\D/g, '') : ''
    if (!cpfValido(identificationNumber)) return erro('CPF do titular inválido', 400)
    cardholderName = typeof b.cardholderName === 'string' ? b.cardholderName.trim().slice(0, 100) : ''
    if (cardholderName.length < 2) return erro('informe o nome do titular do cartão', 400)
  }

  // 8. Sem token, checkout indisponível — antes de tocar na agenda.
  if (!mercadoPagoConfigurado()) {
    return erro('checkout indisponível no momento, tenta de novo em instantes', 503)
  }

  // 9. Revalida o slot na agenda real. Se o Google não responder, não dá
  //    para garantir que o horário está livre — 503 em vez de cobrar um
  //    sinal por um horário que pode estar ocupado.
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

  // 9b. Cartão: valida a bandeira e a parcela contra o Mercado Pago.
  //     Crédito: a parcela escolhida tem que existir em payer_costs para
  //     este valor — é daí que sai o valor exato de cada parcela (com os
  //     juros do MP, se houver). Débito: só à vista. Falha aqui = 400
  //     antes de criar qualquer cobrança.
  let parcelaValidada: ParcelaMp | null = null
  let tipoCartao: string | null = null
  if (metodo === 'cartao') {
    try {
      const metodoMp = await buscarMetodoPagamento(paymentMethodId)
      tipoCartao = metodoMp.paymentTypeId
      if (tipoCartao !== 'credit_card' && tipoCartao !== 'debit_card' && tipoCartao !== 'prepaid_card') {
        return erro('este cartão não é aceito para pagar aqui', 400)
      }
      if (tipoCartao === 'credit_card') {
        const lista = await buscarParcelas({ valor: sinal, paymentMethodId, ...(issuerId !== null ? { issuerId } : {}) })
        parcelaValidada = lista.payerCosts.find((p) => p.installments === parcelas) ?? null
        if (!parcelaValidada) {
          return erro('essa parcela não existe para este valor neste cartão', 400)
        }
      } else if (parcelas !== 1) {
        return erro('no débito o pagamento é à vista', 400)
      }
    } catch (err) {
      if (err instanceof MercadoPagoError) {
        const status = err.status >= 400 && err.status < 600 ? err.status : 502
        return erro(err.message, status)
      }
      console.error('checkout: erro ao validar o cartão:', err instanceof Error ? err.message : 'unknown error')
      return erro('não foi possível validar o cartão agora, tenta de novo em instantes', 502)
    }
  }

  // 10. Cria o pagamento. Os dados da reserva vão no metadata
  //     (tudo string) e no external_reference — é daí que o webhook lê
  //     quando o pagamento for aprovado; nada fica só no navegador.
  //     Plano: o metadata carrega o plano (id, nome, nº de sessões) para
  //     o webhook registrar a compra como plano no atendimento.
  const dataBR = `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`
  const descricao = plano
    ? `${PLANOS[plano].nome} — ${item.nome} — ${dataBR} ${hora}`
    : `Sinal — ${item.nome} — ${dataBR} ${hora}`
  const externalReference = plano
    ? `relaxarhoje-plano-${plano}-${item.slug}-${data.replace(/-/g, '')}-${hora.replace(':', '')}`
    : `relaxarhoje-${item.slug}-${data.replace(/-/g, '')}-${hora.replace(':', '')}`
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || SITE_URL_PUBLIC).replace(/\/$/, '')
  const notificationUrl =
    process.env.MP_NOTIFICATION_URL?.trim() || `${baseUrl}/api/webhook/mercadopago`
  const expiraEm = new Date(Date.now() + QR_VALIDADE_MINUTOS * 60_000)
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
    if (metodo === 'cartao') {
      const pagamento = await criarPagamentoCartao({
        valor: sinal,
        descricao,
        externalReference,
        metadata,
        notificationUrl,
        payerEmail: emailSinteticoPix(zap),
        payerFirstName,
        token: cardToken,
        installments: parcelas,
        paymentMethodId,
        issuerId,
        identificationType: 'CPF',
        identificationNumber,
        cardholderName,
      })
      const parcelaValor = parcelaValidada ? parcelaValidada.installmentAmount : sinal
      return NextResponse.json({
        paymentId: pagamento.paymentId,
        metodo: 'cartao',
        tipoCartao: tipoCartao ?? pagamento.paymentTypeId,
        paymentMethodId: pagamento.paymentMethodId ?? paymentMethodId,
        status: pagamento.status,
        statusDetail: pagamento.statusDetail,
        valorCobrado: sinal,
        parcelas,
        parcelaValor,
        total,
        resto,
        plano: plano ?? '',
        expiraEm: null,
        authUrl: pagamento.authUrl,
        authCreq: pagamento.authCreq,
      })
    }

    const pagamento = await criarPagamentoPix({
      valorSinal: sinal,
      descricao,
      externalReference,
      metadata,
      notificationUrl,
      payerEmail: emailSinteticoPix(zap),
      payerFirstName,
      expiraEm,
    })

    return NextResponse.json({
      paymentId: pagamento.paymentId,
      metodo: 'pix',
      qrCodeBase64: pagamento.qrCodeBase64,
      copiaECola: pagamento.copiaECola,
      valorSinal: sinal,
      total,
      resto,
      plano: plano ?? '',
      expiraEm: pagamento.expiraEm ?? expiraEm.toISOString(),
    })
  } catch (err) {
    if (err instanceof MercadoPagoError) {
      const status = err.status >= 400 && err.status < 600 ? err.status : 502
      return erro(err.message, status)
    }
    console.error('checkout: erro inesperado:', err instanceof Error ? err.message : 'unknown error')
    return erro(
      metodo === 'cartao'
        ? 'não foi possível cobrar no cartão agora, tenta de novo em instantes'
        : 'não foi possível gerar o Pix agora, tenta de novo em instantes',
      502,
    )
  }
}
