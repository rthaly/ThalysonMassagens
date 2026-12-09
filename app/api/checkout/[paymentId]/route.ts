// app/api/checkout/[paymentId]/route.ts
//
// GET /api/checkout/[paymentId] — a página do checkout consulta aqui,
// de tempos em tempos, até o pagamento ser aprovado (Checkout Pro: a
// cliente volta do Mercado Pago e a tela confirma com o status real).
//
// O status vem sempre da API do Mercado Pago (buscarPagamento), nunca de
// nada que o navegador afirme. Mapeamento:
//   approved                          -> approved
//   pending, in_process, in_mediation,
//   authorized                        -> pending
//   rejected, cancelled               -> rejected
//   refunded, charged_back            -> rejected (o dinheiro voltou)
//
// Junto com o status volta a `reserva` (sessão, data, hora, nome,
// valores, plano), lida do metadata do pagamento — é com ela que a
// tela de retorno reconstrói a confirmação sem depender do estado do
// navegador, que se perde no redirecionamento ao Mercado Pago.

import { NextResponse } from 'next/server'
import { MercadoPagoError, buscarPagamento, mercadoPagoConfigurado } from '@/lib/mercadopago'
import { SESSOES_CATALOGO, isPlanoId, type PlanoId } from '@/lib/pricing'
import { isValidDate } from '@/lib/slots'

export const dynamic = 'force-dynamic'

const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const HORA_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

const PENDENTES = new Set(['pending', 'in_process', 'in_mediation', 'authorized'])

type StatusPublico = 'pending' | 'approved' | 'rejected' | 'expired'

type ReservaPublica = {
  sessao: string
  data: string
  hora: string
  nome: string
  total: number
  sinal: number
  plano: PlanoId | ''
  planoNome: string
  sessoesPlano: number
  cupom: string
}

// Reserva para exibição na tela de retorno: só campos válidos passam.
// Metadata ruim vira null (a tela mostra o status sem os detalhes) —
/// nunca quebra a consulta de status.
function reservaFromMetadata(metadata: Record<string, string>): ReservaPublica | null {
  const item = SESSOES_CATALOGO.find((s) => s.slug === metadata.sessao)
  if (!item) return null
  const data = metadata.data ?? ''
  if (!DATA_RE.test(data) || !isValidDate(data)) return null
  const hora = metadata.hora ?? ''
  if (!HORA_RE.test(hora)) return null
  const nome = (metadata.nome ?? '').trim()
  if (nome.length < 2) return null
  const total = Number(metadata.total)
  const sinal = Number(metadata.sinal)
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(sinal) || sinal < 0 || sinal > total) return null
  const planoBruto = (metadata.plano ?? '').trim()
  const plano: PlanoId | '' = planoBruto === '' ? '' : isPlanoId(planoBruto) ? planoBruto : ''
  if (planoBruto !== '' && plano === '') return null
  return {
    sessao: item.slug,
    data,
    hora,
    nome,
    total,
    sinal,
    plano,
    planoNome: (metadata.planoNome ?? '').trim(),
    sessoesPlano: Number(metadata.sessoesPlano) || 0,
    cupom: (metadata.cupom ?? '').trim(),
  }
}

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
      reserva: reservaFromMetadata(pagamento.metadata),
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
