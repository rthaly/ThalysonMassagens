// lib/supabase/admin.ts
//
// Cliente Supabase com a chave service_role — SOMENTE servidor.
//
// Por que existe (auditoria 2026-12-16): as funções SECURITY DEFINER
// (criar_atendimento_pago, anexar_gcal_atendimento, buscar_atendimento_pago,
// remarcar_atendimento) tinham `grant execute ... to anon`, e a anon key é
// pública (vai no navegador). Qualquer pessoa podia chamar
// criar_atendimento_pago direto no PostgREST e gravar um atendimento
// "pago" ([mp:...] + [sinal:ok]) sem pagar nada. A correção é: essas
// funções só executam com service_role (ver
// supabase/seguranca-2026-12-16.sql) e só o servidor, com esta chave,
// chama as funções. A chave NUNCA leva prefixo NEXT_PUBLIC_ e este arquivo
// é server-only: se algum componente de cliente importar daqui, o build
// quebra em vez de vazar a chave.

import 'server-only'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export function supabaseAdminConfigurado(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  )
}

/**
 * Cliente service_role (ignora RLS). Lança quando a chave não está
 * configurada — falhar fechado é o comportamento certo aqui: sem a chave,
 * webhook/remarcação respondem erro e retentam, em vez de voltar a gravar
 * pelo caminho anon aberto.
 */
export function createAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY não configurada no servidor (Vercel > Environment Variables, sem NEXT_PUBLIC_).',
    )
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
