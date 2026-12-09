// app/api/checkout/parcelas/route.ts
//
// GET /api/checkout/parcelas?valor=162&payment_method_id=visa[&bin=411111]
// [&issuer_id=123] — devolve as parcelas REAIS do Mercado Pago para aquele
// valor e bandeira (payer_costs, com valor de cada parcela, total com juros
// e recommended_message exatamente como o MP devolve).
//
// É a mesma fonte que o checkout usa para VALIDAR a parcela escolhida
// pelo cliente (buscarParcelas em lib/mercadopago.ts): nada aqui é
// inventado, arredondado na mão ou tabelado no site. O navegador usa
// primeiro o mp.getInstallments do MercadoPago.js (por BIN, ao digitar o
// cartão); esta rota é o fallback e o que os testes consultam.
//
// Sem token, 503 — igual ao checkout. Valor fora da faixa ou bandeira
// inválida, 400. O MP não devolver parcelas para o valor (ex.: valor
// abaixo do mínimo da bandeira) vira 502 com a mensagem dele.
//
// ATENÇÃO: esta rota é só para CRÉDITO. O endpoint de parcelas do MP não
// cobre débito (debvisa/debmaster devolvem "payment method not found") —
// débito é sempre à vista (1x) e não precisa listar parcelas.

import { NextResponse } from 'next/server'
import { MercadoPagoError, buscarParcelas, mercadoPagoConfigurado } from '@/lib/mercadopago'

export const dynamic = 'force-dynamic'

const METODO_RE = /^[a-z0-9_]{2,32}$/
const BIN_RE = /^\d{6,8}$/
const ISSUER_RE = /^\d{1,10}$/

function erro(mensagem: string, status: number): NextResponse {
  return NextResponse.json({ erro: mensagem }, { status })
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url)
  const valorBruto = url.searchParams.get('valor') ?? ''
  const valor = Number(valorBruto)
  if (!Number.isFinite(valor) || valor <= 0 || valor > 100_000) {
    return erro('valor inválido', 400)
  }
  const paymentMethodId = (url.searchParams.get('payment_method_id') ?? '').trim()
  if (!METODO_RE.test(paymentMethodId)) {
    return erro('bandeira inválida', 400)
  }
  const bin = url.searchParams.get('bin') ?? undefined
  if (bin !== undefined && !BIN_RE.test(bin)) {
    return erro('bin inválido', 400)
  }
  const issuerBruto = url.searchParams.get('issuer_id') ?? undefined
  if (issuerBruto !== undefined && !ISSUER_RE.test(issuerBruto)) {
    return erro('emissor inválido', 400)
  }
  if (!mercadoPagoConfigurado()) {
    return erro('checkout indisponível no momento, tenta de novo em instantes', 503)
  }

  try {
    const parcelas = await buscarParcelas({
      valor,
      paymentMethodId,
      ...(bin ? { bin } : {}),
      ...(issuerBruto ? { issuerId: Number(issuerBruto) } : {}),
    })
    return NextResponse.json({
      paymentMethodId: parcelas.paymentMethodId,
      paymentTypeId: parcelas.paymentTypeId,
      issuerId: parcelas.issuerId,
      valor,
      payerCosts: parcelas.payerCosts.map((p) => ({
        installments: p.installments,
        installmentAmount: p.installmentAmount,
        totalAmount: p.totalAmount,
        recommendedMessage: p.recommendedMessage,
        installmentRate: p.installmentRate,
      })),
    })
  } catch (err) {
    if (err instanceof MercadoPagoError) {
      const status = err.status >= 400 && err.status < 600 ? err.status : 502
      return erro(err.message, status)
    }
    console.error('parcelas: erro inesperado:', err instanceof Error ? err.message : 'unknown error')
    return erro('não foi possível consultar as parcelas agora, tenta de novo em instantes', 502)
  }
}
