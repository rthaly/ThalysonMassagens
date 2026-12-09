// lib/mercadopago.ts
//
// Cliente HTTP direto da API do Mercado Pago (Checkout Transparente, Pix).
// Zero dependência nova: usa só o fetch global e node:crypto — sem SDK.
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
/** E-mail sintético e único por cliente, derivado do WhatsApp (só dígitos). */
export function emailSinteticoPix(whatsappDigitos: string): string {
  const digitos = whatsappDigitos.replace(/\D/g, '')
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
// Busca de um pagamento (o webhook NUNCA confia no corpo da notificação)
// ---------------------------------------------------------------------------

export type PagamentoBuscado = {
  paymentId: string
  status: string
  paymentMethodId: string | null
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
    paymentMethodId: asString(body.payment_method_id),
    externalReference: asString(body.external_reference),
    metadata,
    transactionAmount: asNumber(body.transaction_amount),
    expiraEm: asString(body.date_of_expiration),
  }
}
