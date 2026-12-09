// lib/mercadopago.ts
//
// Cliente HTTP direto da API do Mercado Pago (Checkout Transparente:
// Pix + cartão de crédito/débito com parcelamento).
// Zero dependência nova: usa só o fetch global e node:crypto — sem SDK.
// A tokenização do cartão é feita no navegador com o MercadoPago.js
// oficial (script https://sdk.mercadopago.com/js/v2 + chave pública
// NEXT_PUBLIC_MP_PUBLIC_KEY); os dados do cartão NUNCA passam pelo
// nosso servidor — só o token (uso único) chega em /api/checkout.
//
// O token de PRODUÇÃO (MP_ACCESS_TOKEN, começa com APP_USR-) NUNCA vai
// para o cliente: este arquivo é server-only e só roda em route handlers.

import 'server-only'

import { randomUUID } from 'node:crypto'

const MP_API_BASE = 'https://api.mercadopago.com'

export class MercadoPagoError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'MercadoPagoError'
    this.status = status
  }
}

/** true quando o checkout consegue falar com o Mercado Pago. */
export function mercadoPagoConfigurado(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN?.trim())
}

function accessToken(): string {
  const token = process.env.MP_ACCESS_TOKEN?.trim()
  if (!token) {
    throw new MercadoPagoError('checkout indisponível: MP_ACCESS_TOKEN não configurado.', 503)
  }
  return token
}

// ---------------------------------------------------------------------------
// E-mail sintético do pagador (decisão documentada em RELATORIO-MP.md)
// ---------------------------------------------------------------------------
//
// O Pix do Mercado Pago EXIGE payer.email, mas o checkout aprovado coleta
// só nome + WhatsApp — não pedimos e-mail do cliente. A saída é um e-mail
// sintético, único por cliente, derivado do WhatsApp normalizado (só
// dígitos, sem o 55 — o mesmo formato que o painel grava):
//
//   pix-17991360413@relaxarhoje.com.br
//
// Ele nunca é usado para contato: nenhum comprovante ou mensagem vai para
// esse endereço (não existe caixa postal; se o Mercado Pago tentar enviar,
// a mensagem volta). A confirmação do agendamento chega pelo site e pelo
// WhatsApp. Se o checkout passar a coletar o e-mail real, basta trocar a
// chamada em app/api/checkout/route.ts por esse e-mail — esta função some.
/** E-mail sintético e único por cliente, derivado do WhatsApp (só dígitos).
 *  Sem WhatsApp, usa um endereço fixo válido — o Mercado Pago exige um
 *  e-mail de pagador, mas ele nunca recebe nada de verdade (a confirmação
 *  chega pelo site e pelo WhatsApp quando houver número). */
export function emailSinteticoPix(whatsappDigitos: string): string {
  const digitos = whatsappDigitos.replace(/\D/g, '')
  if (digitos === '') return 'sem-whatsapp@relaxarhoje.com.br'
  return `pix-${digitos}@relaxarhoje.com.br`
}

// ---------------------------------------------------------------------------
// Type guards (sem `any` solto)
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function mensagemErroApi(status: number, body: unknown): string {
  if (isRecord(body)) {
    // Formato de erro do Mercado Pago:
    // { message, error, status, cause: [{ code, description }] }
    const cause = body.cause
    if (Array.isArray(cause) && cause.length > 0 && isRecord(cause[0])) {
      const desc = asString(cause[0].description)
      if (desc) return desc
    }
    const message = asString(body.message)
    if (message) return message
    const error = asString(body.error)
    if (error) return error
  }
  if (status === 401 || status === 403) {
    return 'credencial do Mercado Pago inválida ou expirada. Confira o MP_ACCESS_TOKEN.'
  }
  if (status === 404) return 'pagamento não encontrado no Mercado Pago.'
  if (status >= 500) return 'Mercado Pago indisponível no momento, tenta de novo em instantes.'
  return `Mercado Pago respondeu com erro ${status}.`
}

async function lerJsonResposta(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Criação do pagamento Pix (valor a cobrar: o SINAL na avulsa, o TOTAL
// no plano — o campo se chama valorSinal por história, mas é o valor da
// cobrança; plano paga integral, sem resto).
// ---------------------------------------------------------------------------

export type CriarPagamentoPixInput = {
  valorSinal: number // em reais: 40 no sinal da avulsa; total integral no plano
  descricao: string // ex.: 'Sinal — Sensitiva — 12/12/2026 14:00'
  externalReference: string // ex.: 'relaxarhoje-sensitiva-20261212-1400'
  metadata: Record<string, string> // dados da reserva (tudo string)
  notificationUrl: string // https://relaxarhoje.com.br/api/webhook/mercadopago
  payerEmail: string // e-mail sintético (ver emailSinteticoPix)
  payerFirstName: string // primeiro nome do cliente
  expiraEm: Date // expiração do QR Code (30 min a partir do checkout)
}

export type PagamentoPixCriado = {
  paymentId: string
  qrCodeBase64: string
  copiaECola: string
  status: string
  expiraEm: string | null
}

export async function criarPagamentoPix(input: CriarPagamentoPixInput): Promise<PagamentoPixCriado> {
  if (!Number.isFinite(input.valorSinal) || input.valorSinal <= 0) {
    throw new MercadoPagoError('valor do sinal inválido.', 400)
  }

  const response = await fetch(`${MP_API_BASE}/v1/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken()}`,
      'Content-Type': 'application/json',
      // Obrigatório na doc do Pix: sem ele, uma retentativa de rede pode
      // criar um segundo pagamento (e um segundo QR) para o mesmo sinal.
      'X-Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify({
      transaction_amount: input.valorSinal,
      description: input.descricao,
      payment_method_id: 'pix',
      payer: {
        email: input.payerEmail,
        first_name: input.payerFirstName,
      },
      external_reference: input.externalReference,
      notification_url: input.notificationUrl,
      metadata: input.metadata,
      date_of_expiration: input.expiraEm.toISOString(),
    }),
    cache: 'no-store',
  })

  const body: unknown = await lerJsonResposta(response)
  if (!response.ok) {
    throw new MercadoPagoError(mensagemErroApi(response.status, body), response.status)
  }
  if (!isRecord(body)) {
    throw new MercadoPagoError('resposta inesperada do Mercado Pago.', 502)
  }

  const id = body.id
  const paymentId = typeof id === 'number' ? String(id) : asString(id)
  const status = asString(body.status) ?? 'pending'
  const expiraEm = asString(body.date_of_expiration)

  const poi = isRecord(body.point_of_interaction) ? body.point_of_interaction : null
  const tx = poi !== null && isRecord(poi.transaction_data) ? poi.transaction_data : null
  const qrCodeBase64 = tx !== null ? asString(tx.qr_code_base64) : null
  const copiaECola = tx !== null ? asString(tx.qr_code) : null

  if (!paymentId || !qrCodeBase64 || !copiaECola) {
    throw new MercadoPagoError('o Mercado Pago não devolveu o QR Code do Pix.', 502)
  }

  return { paymentId, qrCodeBase64, copiaECola, status, expiraEm }
}

// ---------------------------------------------------------------------------
// Parcelas reais do Mercado Pago (o cliente NUNCA inventa parcela, juro
// ou valor: o que aparece na tela vem daqui, e o checkout revalida a
// escolha do cliente contra esta mesma fonte antes de criar o pagamento).
// ---------------------------------------------------------------------------
//
// GET /v1/payment_methods/installments?amount=&payment_method_id=
// [&bin=&issuer.id=] — com o access token. Devolve, por método, a lista
// payer_costs com installments, installment_amount, total_amount e
// recommended_message (o texto exato que a tela mostra, sem arredondar
// na mão). Cada opção traz min/max allowed amount: é o MP quem diz se
// aquele valor parcela em N vezes — ex.: o sinal de R$ 40 em geral só
// permite 1x, e é isso que a tela mostra.

export type ParcelaMp = {
  installments: number // nº de parcelas (1 = à vista)
  installmentAmount: number // valor de cada parcela, como o MP devolve
  totalAmount: number // total com juros do MP (se houver), como devolvido
  recommendedMessage: string // ex.: '3x de R$ 54,00 (R$ 162,00)'
  minAllowedAmount: number
  maxAllowedAmount: number
  installmentRate: number // % de juros do MP (0 = sem juros)
}

export type ParcelasMp = {
  paymentMethodId: string
  paymentTypeId: string | null
  issuerId: number | null
  payerCosts: ParcelaMp[]
}

export type BuscarParcelasInput = {
  valor: number // em reais, o valor exato da cobrança (servidor calcula)
  paymentMethodId: string // ex.: 'visa' (crédito) ou 'debvisa' (débito)
  bin?: string // 6 primeiros dígitos do cartão (refina a resposta do MP)
  issuerId?: number
}

function asParcelaMp(value: unknown): ParcelaMp | null {
  if (!isRecord(value)) return null
  const installments = asNumber(value.installments)
  const installmentAmount = asNumber(value.installment_amount)
  const totalAmount = asNumber(value.total_amount)
  if (installments === null || !Number.isInteger(installments) || installments < 1) return null
  if (installmentAmount === null || installmentAmount <= 0) return null
  if (totalAmount === null || totalAmount <= 0) return null
  return {
    installments,
    installmentAmount,
    totalAmount,
    recommendedMessage: asString(value.recommended_message) ?? `${installments}x de R$ ${installmentAmount}`,
    minAllowedAmount: asNumber(value.min_allowed_amount) ?? 0,
    maxAllowedAmount: asNumber(value.max_allowed_amount) ?? Number.POSITIVE_INFINITY,
    installmentRate: asNumber(value.installment_rate) ?? 0,
  }
}

export async function buscarParcelas(input: BuscarParcelasInput): Promise<ParcelasMp> {
  if (!Number.isFinite(input.valor) || input.valor <= 0) {
    throw new MercadoPagoError('valor inválido para consultar as parcelas.', 400)
  }
  if (!/^[a-z0-9_]{2,32}$/.test(input.paymentMethodId)) {
    throw new MercadoPagoError('método de pagamento inválido.', 400)
  }
  const params = new URLSearchParams({
    amount: String(input.valor),
    payment_method_id: input.paymentMethodId,
  })
  if (input.bin) params.set('bin', input.bin)
  if (typeof input.issuerId === 'number') params.set('issuer.id', String(input.issuerId))

  const response = await fetch(`${MP_API_BASE}/v1/payment_methods/installments?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken()}` },
    cache: 'no-store',
  })

  const body: unknown = await lerJsonResposta(response)
  if (!response.ok) {
    throw new MercadoPagoError(mensagemErroApi(response.status, body), response.status)
  }
  if (!Array.isArray(body) || body.length === 0 || !isRecord(body[0])) {
    throw new MercadoPagoError('o Mercado Pago não devolveu as parcelas para este cartão.', 502)
  }
  const primeiro = body[0]
  const payerCosts: ParcelaMp[] = []
  if (Array.isArray(primeiro.payer_costs)) {
    for (const pc of primeiro.payer_costs) {
      const p = asParcelaMp(pc)
      if (p) payerCosts.push(p)
    }
  }
  if (payerCosts.length === 0) {
    throw new MercadoPagoError('o Mercado Pago não devolveu as parcelas para este cartão.', 502)
  }
  const issuerObj = isRecord(primeiro.issuer) ? primeiro.issuer : null
  const issuerId = asNumber(issuerObj !== null ? issuerObj.id : null)
  return {
    paymentMethodId: asString(primeiro.payment_method_id) ?? input.paymentMethodId,
    paymentTypeId: asString(primeiro.payment_type_id),
    issuerId: issuerId !== null && Number.isInteger(issuerId) ? issuerId : null,
    payerCosts,
  }
}

// ---------------------------------------------------------------------------
// Método de pagamento (valida que a bandeira existe e diz o tipo dela).
// Usado para o débito: o débito não tem parcela para validar, então a
// prova de que o método existe e é débito vem daqui.
// ---------------------------------------------------------------------------

export type MetodoPagamentoMp = {
  id: string
  paymentTypeId: string | null
  nome: string | null
}

// ---------------------------------------------------------------------------
// Busca de um método de pagamento (bandeira) pelo id.
//
// CORREÇÃO v12.1: NÃO existe GET /v1/payment_methods/{id} no Mercado Pago
// (a v12 usava esse caminho e todo cartão caía em 404 "resource
// /payment_methods/visa not found"). O endpoint documentado é a LISTA
// GET /v1/payment_methods — busca nela pelo id e devolve o tipo
// (credit_card / debit_card / prepaid_card / ...). É também o que permite
// validar o débito, que o endpoint de parcelas não cobre (ele só lista
// crédito — debvisa/debmaster devolvem "payment method not found").
// ---------------------------------------------------------------------------
export async function buscarMetodoPagamento(paymentMethodId: string): Promise<MetodoPagamentoMp> {
  if (!/^[a-z0-9_]{2,32}$/.test(paymentMethodId)) {
    throw new MercadoPagoError('método de pagamento inválido.', 400)
  }
  const response = await fetch(`${MP_API_BASE}/v1/payment_methods`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken()}` },
    cache: 'no-store',
  })
  const body: unknown = await lerJsonResposta(response)
  if (!response.ok) {
    throw new MercadoPagoError(mensagemErroApi(response.status, body), response.status)
  }
  if (!Array.isArray(body)) {
    throw new MercadoPagoError('resposta inesperada do Mercado Pago.', 502)
  }
  const achado = body.find((m) => isRecord(m) && m.id === paymentMethodId)
  if (!achado || !isRecord(achado)) {
    throw new MercadoPagoError('método de pagamento inválido.', 400)
  }
  return {
    id: asString(achado.id) ?? paymentMethodId,
    paymentTypeId: asString(achado.payment_type_id),
    nome: asString(achado.name),
  }
}

// ---------------------------------------------------------------------------
// Criação do pagamento com CARTÃO (crédito ou débito).
//
// O navegador manda SÓ o token (gerado pelo MercadoPago.js com a chave
// pública): número, CVV e validade nunca chegam aqui — se chegarem, o
// checkout rejeita antes de qualquer chamada ao MP. O valor, as parcelas
// e a bandeira já foram validados em app/api/checkout/route.ts; aqui só
// se executa a cobrança.
//
// 3DS (doc oficial): three_d_secure_mode 'optional' + capture true +
// binary_mode false. Sem desafio, o pagamento já volta approved; com
// desafio, volta pending + status_detail pending_challenge + three_ds_info
// (external_resource_url + creq) — a tela mostra o desafio do banco em
// iframe e continua consultando o status até aprovar ou rejeitar.
// ---------------------------------------------------------------------------

export type CriarPagamentoCartaoInput = {
  valor: number // em reais: sinal na avulsa, total integral no plano
  descricao: string
  externalReference: string
  metadata: Record<string, string>
  notificationUrl: string
  payerEmail: string // e-mail sintético (ver emailSinteticoPix)
  payerFirstName: string
  token: string // CardToken do MercadoPago.js (uso único, 7 dias)
  installments: number // 1 = à vista; > 1 só no crédito, validado antes
  paymentMethodId: string // ex.: 'visa', 'master', 'elo', 'debvisa'
  issuerId: number | null
  identificationType: string // 'CPF'
  identificationNumber: string // só dígitos, 11
  cardholderName: string
}

export type PagamentoCartaoCriado = {
  paymentId: string
  status: string
  statusDetail: string | null
  paymentMethodId: string | null
  paymentTypeId: string | null
  transactionAmount: number | null
  installments: number
  // Desafio 3DS (só quando status=pending + status_detail=pending_challenge)
  authUrl: string | null
  authCreq: string | null
}

export async function criarPagamentoCartao(input: CriarPagamentoCartaoInput): Promise<PagamentoCartaoCriado> {
  if (!Number.isFinite(input.valor) || input.valor <= 0) {
    throw new MercadoPagoError('valor inválido.', 400)
  }
  if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > 12) {
    throw new MercadoPagoError('parcelas inválidas.', 400)
  }

  const response = await fetch(`${MP_API_BASE}/v1/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken()}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify({
      transaction_amount: input.valor,
      token: input.token,
      description: input.descricao,
      installments: input.installments,
      payment_method_id: input.paymentMethodId,
      ...(input.issuerId !== null ? { issuer_id: input.issuerId } : {}),
      payer: {
        email: input.payerEmail,
        first_name: input.payerFirstName,
        identification: {
          type: input.identificationType,
          number: input.identificationNumber,
        },
      },
      external_reference: input.externalReference,
      notification_url: input.notificationUrl,
      metadata: input.metadata,
      // 3DS opcional (recomendação oficial do MP) + captura automática.
      three_d_secure_mode: 'optional',
      capture: true,
      binary_mode: false,
    }),
    cache: 'no-store',
  })

  const body: unknown = await lerJsonResposta(response)
  if (!response.ok) {
    throw new MercadoPagoError(mensagemErroApi(response.status, body), response.status)
  }
  if (!isRecord(body)) {
    throw new MercadoPagoError('resposta inesperada do Mercado Pago.', 502)
  }

  const id = body.id
  const paymentId = typeof id === 'number' ? String(id) : asString(id)
  if (!paymentId) {
    throw new MercadoPagoError('o Mercado Pago não devolveu o id do pagamento.', 502)
  }

  const threeDs = isRecord(body.three_ds_info) ? body.three_ds_info : null
  return {
    paymentId,
    status: asString(body.status) ?? 'pending',
    statusDetail: asString(body.status_detail),
    paymentMethodId: asString(body.payment_method_id),
    paymentTypeId: asString(body.payment_type_id),
    transactionAmount: asNumber(body.transaction_amount),
    installments: input.installments,
    authUrl: threeDs !== null ? asString(threeDs.external_resource_url) : null,
    authCreq: threeDs !== null ? asString(threeDs.creq) : null,
  }
}

// ---------------------------------------------------------------------------
// Busca de um pagamento (o webhook NUNCA confia no corpo da notificação)
// ---------------------------------------------------------------------------

export type PagamentoBuscado = {
  paymentId: string
  status: string
  statusDetail: string | null
  paymentMethodId: string | null
  paymentTypeId: string | null
  installments: number | null
  externalReference: string | null
  metadata: Record<string, string>
  transactionAmount: number | null
  expiraEm: string | null
}

export async function buscarPagamento(paymentId: string): Promise<PagamentoBuscado> {
  const response = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken()}` },
    cache: 'no-store',
  })

  const body: unknown = await lerJsonResposta(response)
  if (!response.ok) {
    throw new MercadoPagoError(mensagemErroApi(response.status, body), response.status)
  }
  if (!isRecord(body)) {
    throw new MercadoPagoError('resposta inesperada do Mercado Pago.', 502)
  }

  const id = body.id
  const idTexto = typeof id === 'number' ? String(id) : asString(id)
  if (!idTexto) {
    throw new MercadoPagoError('resposta inesperada do Mercado Pago.', 502)
  }

  // metadata do Mercado Pago: objeto livre; aqui só valem strings —
  // números/booleans viram string, o resto é ignorado.
  const metadata: Record<string, string> = {}
  if (isRecord(body.metadata)) {
    for (const [chave, valor] of Object.entries(body.metadata)) {
      if (typeof valor === 'string') metadata[chave] = valor
      else if (typeof valor === 'number' || typeof valor === 'boolean') metadata[chave] = String(valor)
    }
  }

  return {
    paymentId: idTexto,
    status: asString(body.status) ?? 'pending',
    statusDetail: asString(body.status_detail),
    paymentMethodId: asString(body.payment_method_id),
    paymentTypeId: asString(body.payment_type_id),
    installments: (() => {
      const n = asNumber(body.installments)
      return n !== null && Number.isInteger(n) ? n : null
    })(),
    externalReference: asString(body.external_reference),
    metadata,
    transactionAmount: asNumber(body.transaction_amount),
    expiraEm: asString(body.date_of_expiration),
  }
}
