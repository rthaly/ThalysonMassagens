// lib/agendamento-pago.ts
//
// Cria o atendimento de um agendamento JÁ PAGO (webhook do Mercado Pago)
// e o evento privado no Google Calendar do dono.
//
// Padrão de escrita pública reutilizado de app/api/remarcar/route.ts:
// o cliente anon do Supabase (lib/supabase/server.ts) NÃO insere direto
// em `atendimentos` — a escrita passa por funções Postgres
// SECURITY DEFINER com `grant execute ... to anon` (ver
// supabase/agendamento-pago.sql, mesmo modelo de `remarcar_atendimento`
// em supabase/fila-gestao.sql). Não existe service role no repo e nenhuma
// credencial nova é necessária.
//
// Fluxo (idempotente por paymentId):
//   1. RPC `criar_atendimento_pago` — se já existir atendimento com a tag
//      [mp:<paymentId>] na obs, devolve o existente sem duplicar.
//   2. Se ainda não houver evento no Google, cria via
//      createOwnerCalendarEvent (lib/calendar.ts, subject do dono via
//      AGENDA_OWNER_USER_ID — sem exigir sessão do dono).
//   3. Anexa a tag [gcal:<eventId>] na obs via RPC
//      `anexar_gcal_atendimento` (best effort: se falhar, o evento já
//      existe e o id volta no retorno — o webhook NÃO deve retentar o
//      fluxo inteiro, senão duplicaria o evento).
// Se o Calendar estiver desligado, só o passo 1 acontece e o retorno traz
// gcalEventId: null — o fluxo de pagamento nunca quebra por causa da agenda.

import 'server-only'

import { createClient } from '@/lib/supabase/server'
import { PLANOS, SESSOES_CATALOGO, isPlanoId, type PlanoId } from '@/lib/pricing'
import { digits } from '@/lib/gestao-inteligente'
import { createOwnerCalendarEvent } from '@/lib/calendar'
import { dentroDoExpediente } from '@/lib/slots'

export type SessaoSlug = (typeof SESSOES_CATALOGO)[number]['slug']

export type CriarAgendamentoPagoInput = {
  sessao: SessaoSlug
  dataISO: string // 'YYYY-MM-DD'
  horaInicio: string // 'HH:MM'
  duracaoMin: number
  nome: string
  whatsapp: string
  cupom: string | null
  total: number
  sinal: number // avulsa: R$ 40; plano: total (pagamento integral)
  paymentId: string // id do pagamento no Mercado Pago (ex.: '12345678901')
  // Plano (só quando a compra foi um plano): a 1ª sessão é agendada agora;
  // as demais sessões do pacote são geridas pelo dono no painel (não há
  // carteira de créditos automática — ver relatório da v11).
  plano?: PlanoId | null
  planoNome?: string
  sessoesPlano?: number
  // Rótulo do método de pagamento ('Mercado Pago Pix', 'Mercado Pago
  // Cartão 3x', ...). Sem ele, usa o rótulo histórico 'Mercado Pago Pix'.
  pagamentoLabel?: string
}

export type CriarAgendamentoPagoResult = {
  atendimentoId: string
  gcalEventId: string | null
}

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const HORA_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/

// Mesmo modelo de app/api/remarcar/route.ts (normZap): o painel grava o
// whatsapp só com dígitos e sem o 55; o cliente pode vir com 55.
function normZap(v: string): string {
  const d = digits(v)
  return d.startsWith('55') && d.length > 11 ? d.slice(2) : d
}

type CriarRpcResult = {
  ok: boolean
  id: string
  ja_existia: boolean
  gcal_id: string | null
}

function isCriarRpcResult(value: unknown): value is CriarRpcResult {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    v.ok === true &&
    typeof v.id === 'string' &&
    typeof v.ja_existia === 'boolean' &&
    (v.gcal_id === null || typeof v.gcal_id === 'string')
  )
}

function validar(input: CriarAgendamentoPagoInput): {
  item: (typeof SESSOES_CATALOGO)[number]
  inicio: Date
  fim: Date
  nome: string
  zap: string
  cupom: string
  plano: PlanoId | null
  planoNome: string
} {
  const item = SESSOES_CATALOGO.find((s) => s.slug === input.sessao)
  if (!item) throw new Error('Sessão inválida.')

  if (!DATA_RE.test(input.dataISO) || Number.isNaN(new Date(`${input.dataISO}T12:00:00-03:00`).getTime())) {
    throw new Error('Data inválida.')
  }
  if (!HORA_RE.test(input.horaInicio)) throw new Error('Hora inválida.')
  if (!Number.isInteger(input.duracaoMin) || input.duracaoMin < 15 || input.duracaoMin > 180) {
    throw new Error('Duração inválida.')
  }
  // São Paulo está em UTC-3 o ano todo (sem horário de verão desde 2019) —
  // mesmo padrão de lib/slots.ts (instant) e app/remarcar/page.tsx.
  const inicio = new Date(`${input.dataISO}T${input.horaInicio}:00-03:00`)
  if (!Number.isFinite(inicio.getTime())) throw new Error('Data/hora inválida.')
  const fim = new Date(inicio.getTime() + input.duracaoMin * 60_000)
  if (!dentroDoExpediente(inicio, fim)) throw new Error('Horário fora do expediente (9h às 22h).')

  const nome = input.nome.trim().slice(0, 100)
  if (!nome) throw new Error('Nome inválido.')
  // WhatsApp OPCIONAL: vazio passa (o atendimento nasce sem contato);
  // preenchido tem que ser válido com DDD.
  const zap = normZap(input.whatsapp)
  if (zap !== '' && (zap.length < 10 || zap.length > 11)) throw new Error('WhatsApp inválido.')
  if (!Number.isFinite(input.total) || input.total <= 0 || input.total > 100_000) {
    throw new Error('Total inválido.')
  }
  if (!Number.isFinite(input.sinal) || input.sinal < 0 || input.sinal > input.total) {
    throw new Error('Sinal inválido.')
  }
  if (!PAYMENT_ID_RE.test(input.paymentId)) throw new Error('Payment id inválido.')

  // Plano: id válido, sem cupom, pago integral (sinal = total). O nome do
  // plano vai para o campo pagamento do atendimento e para o título do
  // evento no Google — sem mudar o SQL (nenhuma coluna nova): a sessão
  // continua com o nome limpo do catálogo para o painel não quebrar
  // (duracaoDaSessao e os agrupamentos por sessão dependem dele).
  let plano: PlanoId | null = null
  let planoNome = ''
  if (input.plano) {
    if (!isPlanoId(input.plano)) throw new Error('Plano inválido.')
    if (item.slug === 'aparo_solo') throw new Error('O aparo não tem plano.')
    if (input.cupom) throw new Error('Cupom não vale para planos.')
    if (input.sinal !== input.total) throw new Error('Plano paga integral.')
    plano = input.plano
    planoNome = (input.planoNome ?? '').trim() || PLANOS[plano].nome
    if (!Number.isInteger(input.sessoesPlano) || (input.sessoesPlano as number) < 1 || (input.sessoesPlano as number) > 6) {
      throw new Error('Sessões do plano inválidas.')
    }
  }

  return {
    item,
    inicio,
    fim,
    nome,
    zap,
    cupom: input.cupom === null ? '' : input.cupom.trim().toUpperCase().slice(0, 40),
    plano,
    planoNome,
  }
}

export async function criarAgendamentoPago(
  input: CriarAgendamentoPagoInput,
): Promise<CriarAgendamentoPagoResult> {
  const { item, inicio, fim, nome, zap, cupom, plano, planoNome } = validar(input)
  const supabase = await createClient()
  // O plano vai no campo pagamento ('Mercado Pago Pix — Plano Mensal'):
  // o painel mostra o texto como está (fallback do PAGAMENTO_LABEL) e a
  // sessão continua limpa. O evento no Google leva o plano no título.
  // O rótulo base vem do método real do pagamento (Pix, cartão, saldo);
  // sem ele, cai no rótulo histórico 'Mercado Pago Pix'.
  const pagamentoBase = (input.pagamentoLabel ?? '').trim() || 'Mercado Pago Pix'
  const pagamentoLabel = plano ? `${pagamentoBase} — ${planoNome}` : pagamentoBase
  const sessaoEvento = plano ? `${item.nome} — ${planoNome}` : item.nome

  // 1. Insert idempotente por [mp:<paymentId>] — a checagem e o insert são
  //    atômicos dentro da função SECURITY DEFINER. Se o pagamento já criou
  //    o atendimento (ex.: webhook do Mercado Pago retentado), volta o
  //    registro existente sem duplicar nada.
  const { data, error } = await supabase.rpc('criar_atendimento_pago', {
    p_sessao: item.nome,
    p_data_hora: inicio.toISOString(),
    p_cliente: nome,
    p_whatsapp: zap,
    p_valor: input.total,
    p_sinal: input.sinal,
    p_pagamento: pagamentoLabel,
    p_cupom: cupom,
    p_payment_id: input.paymentId,
  })
  if (error) {
    console.error('criar_atendimento_pago RPC error:', error.message)
    throw new Error('Não foi possível registrar o agendamento pago.')
  }
  if (!isCriarRpcResult(data)) {
    console.error('criar_atendimento_pago RPC: retorno inesperado')
    throw new Error('Não foi possível registrar o agendamento pago.')
  }

  // Já existia e já tem evento: nada mais a fazer (sem duplicar evento).
  if (data.ja_existia && data.gcal_id) {
    return { atendimentoId: data.id, gcalEventId: data.gcal_id }
  }

  // 2. Evento no Google Calendar do dono. Retorna null quando a agenda não
  //    está ligada (AGENDA_OWNER_USER_ID ausente ou token inválido) — o
  //    atendimento já está salvo e o fluxo segue sem o evento.
  let gcalEventId: string | null = null
  try {
    gcalEventId = await createOwnerCalendarEvent({
      nome,
      telefone: zap,
      sessao: sessaoEvento,
      inicio,
      fim,
      total: input.total,
      sinal: input.sinal,
      cupom: cupom === '' ? null : cupom,
    })
  } catch (err) {
    // Defesa extra: o Calendar nunca pode derrubar o agendamento pago.
    console.error('criarAgendamentoPago: evento não criado:', err instanceof Error ? err.message : 'unknown error')
    gcalEventId = null
  }
  if (!gcalEventId) return { atendimentoId: data.id, gcalEventId: null }

  // 3. Grava a tag [gcal:<eventId>] na obs (mesma tag que o painel lê em
  //    components/gestao-painel.tsx). Best effort: se falhar, o evento já
  //    existe no Google e o id volta no retorno — o webhook não retenta.
  const { error: tagError } = await supabase.rpc('anexar_gcal_atendimento', {
    p_id: data.id,
    p_payment_id: input.paymentId,
    p_gcal_id: gcalEventId,
  })
  if (tagError) {
    console.error(
      `anexar_gcal_atendimento falhou (atendimento ${data.id}, evento ${gcalEventId}):`,
      tagError.message,
    )
  }

  return { atendimentoId: data.id, gcalEventId }
}
