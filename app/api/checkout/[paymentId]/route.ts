// app/api/checkout/[paymentId]/route.ts
//
// GET /api/checkout/[paymentId] — a página do checkout consulta aqui,
// de tempos em tempos, até o pagamento ser aprovado (Pix ou cartão).
//
// O status vem sempre da API do Mercado Pago (buscarPagamento), nunca de
// nada que o navegador afirme. Mapeamento:
//   approved                          -> approved
//   pending, in_process, in_mediation,
//   authorized                        -> pending
//   rejected, cancelled               -> rejected
//   refunded, charged_back            -> rejected (o dinheiro voltou)
//   qualquer um acima com o QR vencido -> expired (o Pix expirou sem
//     pagamento — o cliente precisa gerar outro checkout; cartão não
//     tem expiração de QR, então nunca vira expired por aqui)

import { NextResponse } from 'next/server'
import { MercadoPagoError, buscarPagamento, mercadoPagoConfigurado } from '@/lib/mercadopago'

export const dynamic = 'force-dynamic'

const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

const PENDENTES = new Set(['pending', 'in_process', 'in_mediation', 'authorized'])

type StatusPublico = 'pending' | 'approved' | 'rejected' | 'expired'

function mapearStatus(statusMp: string, expiraEm: string | null): StatusPublico {
  if (statusMp === 'approved') return 'approved'
  const expirado = expiraEm !== null && Number.isFinite(new Date(expiraEm).getTime()) && Date.now() > new Date(expiraEm).getTime()
  if (expirado) return 'expired'
  if (PENDENTES.has(statusMp)) return 'pending'
  return 'rejected'
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ paymentId: string }> },
): Promise<NextResponse> {
  const { paymentId } = await context.params
  if (!PAYMENT_ID_RE.test(paymentId)) {
    return NextResponse.json({ erro: 'pagamento inválido' }, { status: 400 })
  }
  if (!mercadoPagoConfigurado()) {
    return NextResponse.json({ erro: 'checkout indisponível no momento, tenta de novo em instantes' }, { status: 503 })
  }

  try {
    const pagamento = await buscarPagamento(paymentId)
    return NextResponse.json({
      status: mapearStatus(pagamento.status, pagamento.expiraEm),
      paymentId: pagamento.paymentId,
      expiraEm: pagamento.expiraEm,
      paymentMethodId: pagamento.paymentMethodId,
      paymentTypeId: pagamento.paymentTypeId,
      installments: pagamento.installments,
    })
  } catch (err) {
    if (err instanceof MercadoPagoError) {
      if (err.status === 404) {
        return NextResponse.json({ erro: 'pagamento não encontrado' }, { status: 404 })
      }
      return NextResponse.json({ erro: err.message }, { status: 502 })
    }
    console.error('checkout status: erro inesperado:', err instanceof Error ? err.message : 'unknown error')
    return NextResponse.json({ erro: 'não foi possível consultar o pagamento agora' }, { status: 502 })
  }
}
