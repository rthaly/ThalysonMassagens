// lib/mercadopago.ts
//
// Cliente HTTP direto da API do Mercado Pago (Checkout Pro: o cliente
// paga DENTRO do checkout do Mercado Pago — Pix, cartão à vista ou
// parcelado, tudo lá; o site só cria a preferência e redireciona).
// Zero dependência nova: usa só o fetch global e node:crypto — sem SDK.
// Nenhum dado de cartão passa pelo site, nem token: o navegador nunca
// vê o MercadoPago.js e o servidor nunca recebe dado de pagamento.
//
// O token de PRODUÇÃO (MP_ACCESS_TOKEN, começa com APP_USR-) NUNCA vai
// para o cliente: este arquivo é server-only e só roda em route handlers.
//
// Fluxo (v13):
//   1. POST /api/checkout valida a reserva e cria a PREFERÊNCIA
//      (POST /checkout/preferences) com o valor exato da cobrança
//      (sinal R$ 40 na avulsa, total integral no plano), os dados da
//      reserva no `metadata` e no `external_reference`, `back_urls`
//      para as páginas de retorno do site e `notification_url` para o
//      webhook. Devolve o `init_point` — o navegador redireciona para
//      lá (no celular abre o app do MP quando instalado).
//   2. O cliente paga lá dentro. O Mercado Pago copia o
//      `external_reference` e o `metadata` da preferência para o
//      pagamento criado — é daí que o webhook lê a reserva.
//   3. Webhook (POST /api/webhook/mercadopago): busca o pagamento na
//      API, valida o metadata, re-checa o slot e cria o agendamento
//      (idempotente por paymentId). Mesmo caminho de antes; só o
//      método aceito mudou (agora inclui saldo do Mercado Pago, que o
//      Checkout Pro oferece, e exclui boleto — ver a preferência).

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
// O Mercado Pago pede um e-mail de pagador na preferência, mas o
// checkout aprovado coleta só nome + WhatsApp — não pedimos e-mail do
// cliente. A saída é um e-mail sintético, único por cliente, derivado
// do WhatsApp normalizado (só dígitos, sem o 55 — o mesmo formato que
// o painel grava):
//
//   pix-17991360413@relaxarhoje.com.br
//
// Ele nunca é usado para contato: nenhum comprovante ou mensagem vai
// para esse endereço (não existe caixa postal; se o Mercado Pago
// tentar enviar, a mensagem volta). A confirmação do agendamento chega
// pelo site e pelo WhatsApp. Se o checkout passar a coletar o e-mail
// real, basta trocar a chamada em app/api/checkout/route.ts por esse
// e-mail — esta função some.
/** E-mail sintético e único por cliente, derivado do WhatsApp (só dígitos).
 *  Sem WhatsApp, usa um endereço fixo válido — o Mercado Pago exige um
 *  e-mail de pagador, mas ele nunca recebe nada de verdade (a confirmação
 *  chega pelo site e pelo WhatsApp quando houver número). */
export function emailSinteticoPagador(whatsappDigitos: string): string {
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
// Preferência do Checkout Pro (POST /checkout/preferences).
//
// O valor é o da cobrança: o SINAL (ou o TOTAL, quando a cliente paga tudo de uma vez) na avulsa, o TOTAL no plano — o campo
// se chama valorCobrado por isso (plano paga integral, sem resto).
// O pagamento criado a partir da preferência herda o
// external_reference e o metadata — o webhook e a tela de retorno leem
// a reserva daí; nada fica só no navegador.
//
// back_urls: o Mercado Pago acrescenta `payment_id`, `status`,
// `collection_id` etc. na volta. `auto_return: 'approved'` redireciona
// sozinho quando o pagamento é aprovado com cartão; no Pix, o cliente
// volta pelo botão "Voltar ao site" do próprio Mercado Pago — a tela
// de retorno cobre os dois casos consultando o status na API.
//
// Métodos: boleto e pagamento em lotérica/ATM são EXCLUÍDOS — são
// pagos fora da hora, dias depois, e o agendamento depende de
// confirmação imediata (slot travado só depois do pagamento aprovado).
// Ficam Pix, cartão (crédito/débito, à vista ou parcelado — a cliente
// escolhe lá dentro) e saldo do Mercado Pago.
// ---------------------------------------------------------------------------

export type CriarPreferenciaInput = {
  valorCobrado: number // em reais: 40 no sinal da avulsa; total integral no plano
  titulo: string // ex.: 'Sinal — RLXHJ — 12/12/2026 14:00' (aparece no checkout do MP)
  descricao: string // ex.: 'Sinal — RLXHJ — 12/12/2026 14:00'
  externalReference: string // ex.: 'relaxarhoje-sensitiva-20261212-1400'
  metadata: Record<string, string> // dados da reserva (tudo string)
  notificationUrl: string // https://relaxarhoje.com.br/api/webhook/mercadopago
  backUrls: { success: string; pending: string; failure: string }
  payerEmail: string // e-mail sintético (ver emailSinteticoPagador)
  payerFirstName: string // primeiro nome do cliente
}

export type PreferenciaCriada = {
  preferenceId: string
  initPoint: string
}

export async function criarPreferenciaCheckoutPro(
  input: CriarPreferenciaInput,
): Promise<PreferenciaCriada> {
  if (!Number.isFinite(input.valorCobrado) || input.valorCobrado <= 0) {
    throw new MercadoPagoError('valor da cobrança inválido.', 400)
  }

  const response = await fetch(`${MP_API_BASE}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken()}`,
      'Content-Type': 'application/json',
      // Uma retentativa de rede não pode criar uma segunda preferência
      // para a mesma reserva.
      'X-Idempotency-Key': randomUUID(),
    },
    body: JSON.stringify({
      items: [
        {
          title: input.titulo,
          description: input.descricao,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: input.valorCobrado,
        },
      ],
      payer: {
        email: input.payerEmail,
        first_name: input.payerFirstName,
      },
      external_reference: input.externalReference,
      metadata: input.metadata,
      notification_url: input.notificationUrl,
      back_urls: input.backUrls,
      auto_return: 'approved', statement_descriptor: 'RLXHJ', // rótulo na fatura do cartão
      payment_methods: {
        excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
      },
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

  const preferenceId = asString(body.id)
  const initPoint = asString(body.init_point)
  if (!preferenceId || !initPoint) {
    throw new MercadoPagoError('o Mercado Pago não devolveu o checkout.', 502)
  }

  return { preferenceId, initPoint }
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
