// app/api/checkout/[paymentId]/agendamento/route.ts
//
// GET /api/checkout/[paymentId]/agendamento — a página consulta aqui,
// depois do Pix aprovado, até o webhook criar o atendimento (e o evento
// no Google Agenda). Leitura pura: nunca cria nada, nunca trava horário.
//
// O webhook do Mercado Pago cria o atendimento de forma assíncrona —
// pode ainda não existir quando o pagamento já foi aprovado na tela.
// Por isso a página só afirma "horário é teu" quando esta rota responde
// agendado: true. Se o RPC falhar (ex.: supabase/agendamento-pago.sql
// ainda não rodado, função inexistente), responde 503 — nunca 500, pra
// não parecer erro do Mercado Pago nem sugerir retentativa do webhook.

import { NextResponse } from 'next/server'
import { createAdminClient, supabaseAdminConfigurado } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

type BuscarAtendimentoPagoResult = {
  ok: boolean
  id: string | null
  gcal_id: string | null
}

function isBuscarResult(value: unknown): value is BuscarAtendimentoPagoResult {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    v.ok === true &&
    (v.id === null || typeof v.id === 'string') &&
    (v.gcal_id === null || typeof v.gcal_id === 'string')
  )
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ paymentId: string }> },
): Promise<NextResponse> {
  const { paymentId } = await context.params
  if (!PAYMENT_ID_RE.test(paymentId)) {
    return NextResponse.json({ erro: 'pagamento inválido' }, { status: 400 })
  }

  if (!supabaseAdminConfigurado()) {
    return NextResponse.json({ erro: 'não foi possível confirmar o agendamento agora' }, { status: 503 })
  }
  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('buscar_atendimento_pago', {
    p_payment_id: paymentId,
  })
  if (error) {
    console.error('buscar_atendimento_pago RPC error:', error.message)
    return NextResponse.json({ erro: 'não foi possível confirmar o agendamento agora' }, { status: 503 })
  }
  if (!isBuscarResult(data)) {
    console.error('buscar_atendimento_pago RPC: retorno inesperado')
    return NextResponse.json({ erro: 'não foi possível confirmar o agendamento agora' }, { status: 503 })
  }

  return NextResponse.json({
    agendado: data.id !== null,
    atendimentoId: data.id,
    gcalEventId: data.gcal_id,
  })
}
