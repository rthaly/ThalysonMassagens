// Camada de dados da tabela `fila_gestao` (lista de espera + follow-up).
// O client recebido é o mesmo de components/gestao-painel.tsx
// (createClient de lib/supabase/client.ts, sessão do dono autenticado).
// Até o SQL de supabase/fila-gestao.sql ser rodado no Supabase, a tabela
// não existe: listarFila devolve tabelaAusente em vez de quebrar a tela.

import type { SupabaseClient } from '@supabase/supabase-js'

export type FilaTipo = 'espera' | 'followup'

export type FilaItem = {
  id: string
  tipo: FilaTipo
  nome: string
  whatsapp: string
  sessao: string
  data_desejada: string | null
  hora_desejada: string | null
  enviado: boolean
  resolvido: boolean
  obs: string
  criado_em: string
}

const MSG_SQL_NAO_RODADO =
  'não foi possível salvar — confira se o SQL da fila já foi rodado no Supabase'

// Detecta erro de tabela inexistente (Postgres 42P01, que o Supabase
// repassa no campo `code`, ou mensagem com "fila_gestao" + "does not exist").
export function isTabelaFilaAusente(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = (error as { code?: unknown }).code
  if (code === '42P01' || code === 'PGRST205') return true
  const message = (error as { message?: unknown }).message
  if (typeof message !== 'string') return false
  const msg = message.toLowerCase()
  return (
    msg.includes('fila_gestao') &&
    (msg.includes('does not exist') || msg.includes('relation') || msg.includes('could not find the table'))
  )
}

function toFilaItem(row: Record<string, unknown>): FilaItem {
  return {
    id: String(row.id ?? ''),
    tipo: row.tipo === 'followup' ? 'followup' : 'espera',
    nome: String(row.nome ?? ''),
    whatsapp: String(row.whatsapp ?? ''),
    sessao: String(row.sessao ?? ''),
    data_desejada: typeof row.data_desejada === 'string' ? row.data_desejada : null,
    hora_desejada: typeof row.hora_desejada === 'string' ? row.hora_desejada : null,
    enviado: row.enviado === true,
    resolvido: row.resolvido === true,
    obs: typeof row.obs === 'string' ? row.obs : '',
    criado_em: String(row.criado_em ?? ''),
  }
}

// Ordem da fila = ordem de chegada (criado_em asc). Se a tabela ainda não
// existe, devolve lista vazia com o sinalizador, sem lançar erro.
export async function listarFila(supabase: SupabaseClient): Promise<{ itens: FilaItem[]; tabelaAusente: boolean }> {
  const { data, error } = await supabase.from('fila_gestao').select('*').order('criado_em', { ascending: true })
  if (error) {
    if (isTabelaFilaAusente(error)) return { itens: [], tabelaAusente: true }
    throw new Error('não foi possível carregar a fila — tente de novo em alguns minutos.')
  }
  return { itens: (data ?? []).map((row) => toFilaItem(row as Record<string, unknown>)), tabelaAusente: false }
}

export async function adicionarFila(
  supabase: SupabaseClient,
  input: {
    tipo: FilaTipo
    nome: string
    whatsapp: string
    sessao: string
    data_desejada?: string | null
    hora_desejada?: string | null
    obs?: string
  },
): Promise<{ ok: boolean; erro?: string }> {
  const nome = input.nome.trim()
  const whatsapp = input.whatsapp.trim()
  const sessao = input.sessao.trim()
  if (!nome) return { ok: false, erro: 'informe o nome.' }
  if (!whatsapp) return { ok: false, erro: 'informe o whatsapp.' }
  if (!sessao) return { ok: false, erro: 'informe a sessão.' }
  const { error } = await supabase.from('fila_gestao').insert({
    tipo: input.tipo,
    nome,
    whatsapp,
    sessao,
    data_desejada: input.data_desejada ?? null,
    hora_desejada: input.hora_desejada ?? null,
    obs: (input.obs ?? '').trim(),
  })
  if (error) {
    if (isTabelaFilaAusente(error)) throw new Error(MSG_SQL_NAO_RODADO)
    throw new Error(MSG_SQL_NAO_RODADO)
  }
  return { ok: true }
}

export async function marcarEnviado(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from('fila_gestao').update({ enviado: true }).eq('id', id)
  if (error) {
    if (isTabelaFilaAusente(error)) throw new Error(MSG_SQL_NAO_RODADO)
    throw new Error('não foi possível marcar como enviado — tente de novo.')
  }
}

export async function resolverFila(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from('fila_gestao').update({ resolvido: true }).eq('id', id)
  if (error) {
    if (isTabelaFilaAusente(error)) throw new Error(MSG_SQL_NAO_RODADO)
    throw new Error('não foi possível resolver o item — tente de novo.')
  }
}

export async function removerFila(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from('fila_gestao').delete().eq('id', id)
  if (error) {
    if (isTabelaFilaAusente(error)) throw new Error(MSG_SQL_NAO_RODADO)
    throw new Error('não foi possível remover o item — tente de novo.')
  }
}
