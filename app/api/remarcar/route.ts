import { NextResponse } from 'next/server'
import { getToken } from '@vercel/connect'
import { createAdminClient, supabaseAdminConfigurado } from '@/lib/supabase/admin'
import { ipDaRequisicao, rateLimited } from '@/lib/rate-limit'
import { CALENDAR_SCOPES, CONNECTOR_UID, readPublicBusy } from '@/lib/calendar'
import { freeSlots } from '@/lib/slots'
import { LOCAL_PADRAO, SESSOES_CATALOGO } from '@/lib/pricing'
import { PRAZO_REMARCAR_HORAS, digits, horaSp, nomePublico, primeiroNome, spDateKey } from '@/lib/gestao-inteligente'

export const dynamic = 'force-dynamic'

const NAO_ENCONTRADO = { erro: 'atendimento não encontrado' }

type AtendimentoRow = {
  id: string
  data_hora: string
  cliente: string
  whatsapp: string
  sessao: string
  valor: number
  sinal: number
  status: string
}

type RemarcarResult = {
  ok: boolean
  old_data_hora?: string
  old_gcal_id?: string | null
  cliente?: string
  sessao?: string
  valor?: number
  sinal?: number
}

const GCAL_ID_RE = /^[a-zA-Z0-9_-]{5,1024}$/

async function buscarAtendimento(supabase: ReturnType<typeof createAdminClient>, id: string) {
  const { data, error } = await supabase
    .from('atendimentos')
    .select('id, data_hora, cliente, whatsapp, sessao, valor, sinal, status')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null
  return data as AtendimentoRow
}

function confereDono(a: AtendimentoRow, whatsapp: string) {
  return normZap(a.whatsapp) === normZap(whatsapp) && a.status === 'marcado'
}

// O painel grava o whatsapp só com dígitos e sem o 55 (ex.: 17991360413), mas o
// cliente pode digitar com 55 (ex.: 5517991360413). Normaliza antes de comparar
// e de chamar o RPC, senão a função SQL levantaria 'whats não confere'.
function normZap(v: string) {
  const d = digits(v)
  return d.startsWith('55') && d.length > 11 ? d.slice(2) : d
}

function tokenAgenda() {
  const ownerId = process.env.AGENDA_OWNER_USER_ID?.trim()
  if (!ownerId) return null
  return getToken(CONNECTOR_UID, { subject: { type: 'user', id: ownerId }, scopes: CALENDAR_SCOPES })
}

async function criarEventoGoogle(token: string, input: { nome: string; telefone: string; sessao: string; inicio: Date; fim: Date; total: number; sinal: number }) {
  const inicio = input.inicio
  const fim = input.fim
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=0&sendUpdates=none', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: `${input.sessao} · ${input.nome}`,
      description: `Atendimento presencial.\nWhatsApp: ${input.telefone}\nTotal: R$ ${input.total.toFixed(2)}\nSinal: R$ ${input.sinal.toFixed(2)}`,
      location: LOCAL_PADRAO,
      visibility: 'private',
      start: { dateTime: inicio.toISOString(), timeZone: 'America/Sao_Paulo' },
      end: { dateTime: fim.toISOString(), timeZone: 'America/Sao_Paulo' },
    }),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Não foi possível criar o evento no Google Calendar.')
  const event = (await response.json()) as { id?: unknown }
  return typeof event.id === 'string' ? event.id : null
}

async function apagarEventoGoogle(token: string, eventId: string) {
  if (!GCAL_ID_RE.test(eventId)) return
  try {
    await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
  } catch {
    // best effort: o evento antigo fica na agenda e pode ser apagado à mão.
  }
}

export async function GET(request: Request) {
  // Sem limite, dava para chutar o whatsapp de um atendimento conhecido
  // até acertar (a resposta confirma nome/sessão/valor). 20/10min por IP.
  if (rateLimited(`remarcar:${ipDaRequisicao(request)}`, 20, 10 * 60_000)) {
    return NextResponse.json({ erro: 'muitas tentativas, aguarde alguns minutos' }, { status: 429 })
  }
  const url = new URL(request.url)
  const id = url.searchParams.get('id') ?? ''
  const whatsapp = url.searchParams.get('whatsapp') ?? ''
  if (!id || !whatsapp) return NextResponse.json(NAO_ENCONTRADO, { status: 404 })
  if (!supabaseAdminConfigurado()) return NextResponse.json(NAO_ENCONTRADO, { status: 404 })
  const supabase = createAdminClient()
  const a = await buscarAtendimento(supabase, id)
  if (!a || !confereDono(a, whatsapp)) return NextResponse.json(NAO_ENCONTRADO, { status: 404 })
  return NextResponse.json({
    nome: primeiroNome(a.cliente),
    sessaoPublica: nomePublico(a.sessao),
    data_hora: a.data_hora,
    valor: a.valor,
    sinal: a.sinal,
  })
}

export async function POST(request: Request) {
  if (rateLimited(`remarcar:${ipDaRequisicao(request)}`, 20, 10 * 60_000)) {
    return NextResponse.json({ erro: 'muitas tentativas, aguarde alguns minutos' }, { status: 429 })
  }
  let body: { id?: unknown; whatsapp?: unknown; nova_data_hora?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ erro: 'informe o id, o whatsapp e o novo horário' }, { status: 400 })
  }
  const id = typeof body.id === 'string' ? body.id : ''
  const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp : ''
  const novaTexto = typeof body.nova_data_hora === 'string' ? body.nova_data_hora : ''
  if (!id || !whatsapp || !novaTexto) {
    return NextResponse.json({ erro: 'informe o id, o whatsapp e o novo horário' }, { status: 400 })
  }
  const nova = new Date(novaTexto)
  if (!Number.isFinite(nova.getTime()) || nova.getTime() < Date.now() + PRAZO_REMARCAR_HORAS * 60 * 60_000) {
    return NextResponse.json({ erro: 'remarcação só até 12h antes da sessão' }, { status: 400 })
  }

  const ownerId = process.env.AGENDA_OWNER_USER_ID?.trim()
  if (!ownerId) return NextResponse.json({ erro: 'agenda não configurada' }, { status: 500 })

  if (!supabaseAdminConfigurado()) return NextResponse.json({ erro: 'agenda não configurada' }, { status: 500 })
  const supabase = createAdminClient()
  const a = await buscarAtendimento(supabase, id)
  if (!a || !confereDono(a, whatsapp)) return NextResponse.json(NAO_ENCONTRADO, { status: 404 })

  const item = SESSOES_CATALOGO.find((s) => s.nome === a.sessao)
  if (!item) return NextResponse.json({ erro: 'esse horário não está mais livre' }, { status: 400 })
  const duracao = item.duracao

  const diaChave = spDateKey(nova)
  const inicioDia = new Date(`${diaChave}T00:00:00-03:00`)
  const fimDia = new Date(inicioDia.getTime() + 24 * 60 * 60_000)
  const busy = await readPublicBusy(inicioDia, fimDia)
  if (busy === null) {
    return NextResponse.json({ erro: 'não consegui conferir a agenda agora, tenta de novo em instantes' }, { status: 500 })
  }
  const livres = freeSlots(diaChave, duracao, false, busy)
  if (!livres.includes(horaSp(nova.toISOString()))) {
    return NextResponse.json({ erro: 'esse horário não está mais livre' }, { status: 400 })
  }

  let token: string | null
  try {
    token = await tokenAgenda()
  } catch {
    return NextResponse.json({ erro: 'agenda não configurada' }, { status: 500 })
  }
  if (!token) return NextResponse.json({ erro: 'agenda não configurada' }, { status: 500 })

  const fim = new Date(nova.getTime() + duracao * 60_000)
  let novoGcalId: string | null
  try {
    novoGcalId = await criarEventoGoogle(token, {
      nome: a.cliente.trim().slice(0, 100),
      telefone: a.whatsapp.replace(/[^+0-9()\- ]/g, '').slice(0, 32),
      sessao: a.sessao.trim().slice(0, 100),
      inicio: nova,
      fim,
      total: a.valor,
      sinal: a.sinal,
    })
  } catch {
    return NextResponse.json({ erro: 'não foi possível remarcar' }, { status: 400 })
  }
  if (!novoGcalId) return NextResponse.json({ erro: 'não foi possível remarcar' }, { status: 400 })

  const { data, error } = await supabase.rpc('remarcar_atendimento', {
    p_id: a.id,
    p_whatsapp: normZap(whatsapp),
    p_nova_data_hora: nova.toISOString(),
    p_novo_gcal_id: novoGcalId,
  })
  if (error) {
    await apagarEventoGoogle(token, novoGcalId)
    const msg = error.message ?? ''
    if (error.code === '42883' || msg.includes('does not exist')) {
      return NextResponse.json({ erro: 'remarcação automática ainda não configurada — rode o SQL supabase/fila-gestao.sql no Supabase e tente de novo' }, { status: 400 })
    }
    return NextResponse.json({ erro: msg || 'não foi possível remarcar' }, { status: 400 })
  }
  const resultado = data as RemarcarResult | null
  if (!resultado || resultado.ok === false) {
    await apagarEventoGoogle(token, novoGcalId)
    return NextResponse.json({ erro: 'não foi possível remarcar' }, { status: 400 })
  }

  if (resultado.old_gcal_id) await apagarEventoGoogle(token, resultado.old_gcal_id)

  return NextResponse.json({ ok: true, nova_data_hora: nova.toISOString(), sessaoPublica: nomePublico(a.sessao) })
}
