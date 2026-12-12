// lib/calendar.ts — VERSÃO COMPLETA (substitui o arquivo atual).
//
// O que mudou em relação ao remoto (main 7b55883): NADA foi removido.
// readPublicBusy, CONNECTOR_UID, CALENDAR_SCOPES e BusyInterval continuam
// idênticos. Só foi acrescentado createOwnerCalendarEvent: a criação de
// evento com o subject do dono (AGENDA_OWNER_USER_ID) fora de uma sessão
// do dono — o mesmo padrão que app/api/remarcar/route.ts já usa na função
// local criarEventoGoogle, agora centralizado aqui para o agendamento pago
// (lib/agendamento-pago.ts) reutilizar sem duplicar o fetch.
//
// NÃO usa googleapis nem GOOGLE_*: mesmo padrão do repo, getToken do
// @vercel/connect + fetch direto em www.googleapis.com/calendar/v3.

import 'server-only'
import { getToken } from '@vercel/connect'
import { LOCAL_PADRAO } from '@/lib/pricing'
import { dentroDoExpediente } from '@/lib/slots'

export const CONNECTOR_UID = 'google/agenda-relaxar-hoje'
export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events']

export type BusyInterval = { start: string; end: string }

/**
 * Consulta só os períodos ocupados (início/fim) da agenda principal do Thalyson.
 * Nenhum título, nome de cliente ou local sai do servidor.
 * Precisa de AGENDA_OWNER_USER_ID (id do usuário Supabase que autorizou o Google em /gestao).
 */
export async function readPublicBusy(start: Date, end: Date): Promise<BusyInterval[] | null> {
  const ownerId = process.env.AGENDA_OWNER_USER_ID?.trim()
  if (!ownerId) return null
  try {
    const token = await getToken(CONNECTOR_UID, { subject: { type: 'user', id: ownerId }, scopes: CALENDAR_SCOPES })
    const response = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeMin: start.toISOString(), timeMax: end.toISOString(), timeZone: 'America/Sao_Paulo', items: [{ id: 'primary' }] }),
      cache: 'no-store',
    })
    if (!response.ok) {
      console.error('Google Calendar freeBusy error:', response.status)
      return null
    }
    const data = await response.json()
    const busy: unknown = data?.calendars?.primary?.busy
    if (!Array.isArray(busy)) return []
    return busy
      .filter((item): item is BusyInterval => typeof item?.start === 'string' && typeof item?.end === 'string')
      .map(({ start: s, end: e }) => ({ start: s, end: e }))
  } catch (error) {
    console.error('readPublicBusy failed:', error instanceof Error ? error.message : 'unknown error')
    return null
  }
}

export type OwnerCalendarEventInput = {
  nome: string
  telefone: string
  sessao: string
  inicio: Date
  fim: Date
  total: number
  sinal: number
  cupom: string | null
}

/**
 * Cria um evento privado na agenda principal do dono, SEM exigir sessão
 * do dono: usa AGENDA_OWNER_USER_ID (o mesmo subject de readPublicBusy e
 * de tokenAgenda() em app/api/remarcar/route.ts). É o que permite o
 * webhook do Mercado Pago criar o evento a partir de uma rota pública.
 *
 * Retorna o id do evento, ou null quando a agenda não está ligada
 * (AGENDA_OWNER_USER_ID ausente, token inválido ou erro do Google) — quem
 * chama trata null como "sem evento" e segue o fluxo sem quebrar.
 * Só lança erro quando os dados de entrada são inválidos.
 */
export async function createOwnerCalendarEvent(input: OwnerCalendarEventInput): Promise<string | null> {
  const ownerId = process.env.AGENDA_OWNER_USER_ID?.trim()
  if (!ownerId) {
    console.warn('createOwnerCalendarEvent: AGENDA_OWNER_USER_ID ausente — evento não criado.')
    return null
  }
  const inicio = input.inicio
  const fim = input.fim
  if (!Number.isFinite(inicio.getTime()) || !Number.isFinite(fim.getTime()) || fim <= inicio || fim.getTime() - inicio.getTime() > 180 * 60 * 1000) {
    throw new Error('Horário inválido.')
  }
  if (!dentroDoExpediente(inicio, fim)) throw new Error('Fora do expediente: termina depois das 22h.')
  const nome = input.nome.trim().slice(0, 100)
  const telefone = input.telefone.replace(/[^+0-9()\- ]/g, '').slice(0, 32)
  const sessao = input.sessao.trim().slice(0, 100)
  const cupom = input.cupom?.trim().toUpperCase().slice(0, 40) ?? ''
  // Telefone OPCIONAL: sem WhatsApp o evento é criado do mesmo jeito (é
  // ele que trava o slot na agenda do dono) — a descrição marca
  // "sem contato" para o dono ver que não tem como alcançar a cliente.
  if (!nome || !sessao || !Number.isFinite(input.total) || input.total < 0 || !Number.isFinite(input.sinal) || input.sinal < 0 || input.sinal > input.total) {
    throw new Error('Dados do agendamento inválidos.')
  }
  try {
    const token = await getToken(CONNECTOR_UID, { subject: { type: 'user', id: ownerId }, scopes: CALENDAR_SCOPES })
    const descricao = [
      'Atendimento presencial.',
      `WhatsApp: ${telefone || 'sem contato'}`,
      `Total: R$ ${input.total.toFixed(2)}`,
      `Sinal: R$ ${input.sinal.toFixed(2)}`,
      ...(cupom ? [`Cupom: ${cupom}`] : []),
    ].join('\n')
    // Presencial: sem convidados/conferência (nada de Meet) e sem e-mail de convite.
    const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=0&sendUpdates=none', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: `${sessao} · ${nome}`,
        description: descricao,
        location: LOCAL_PADRAO,
        visibility: 'private',
        start: { dateTime: inicio.toISOString(), timeZone: 'America/Sao_Paulo' },
        end: { dateTime: fim.toISOString(), timeZone: 'America/Sao_Paulo' },
      }),
      cache: 'no-store',
    })
    if (!response.ok) {
      console.error('Google Calendar create event error:', response.status)
      return null
    }
    const event = (await response.json()) as { id?: unknown }
    return typeof event.id === 'string' ? event.id : null
  } catch (error) {
    console.error('createOwnerCalendarEvent failed:', error instanceof Error ? error.message : 'unknown error')
    return null
  }
}
