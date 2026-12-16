-- ============================================================================
-- supabase/seguranca-2026-12-16.sql — correções da auditoria de 16/12/2026.
-- Rodar UMA vez no Supabase Dashboard > SQL Editor, NA ORDEM abaixo.
--
-- ORDEM IMPORTA (senão o site quebra no meio):
--   1. Na Vercel, criar SUPABASE_SERVICE_ROLE_KEY (valor: Supabase >
--      Settings > API > service_role; SEM prefixo NEXT_PUBLIC_).
--   2. Publicar o código novo (lib/supabase/admin.ts + rotas usando ele).
--   3. Rodar este SQL inteiro.
--   4. No Supabase, Authentication > Sign In / Up: DESLIGAR "Allow new
--      users to sign up" (a conta do dono já existe; cadastro aberto +
--      política antiga = estranho autenticado lendo a fila/atendimentos).
--   5. Conferir com as consultas do fim do arquivo.
--
-- O que estava aberto:
--   a) criar_atendimento_pago / anexar_gcal_atendimento /
--      buscar_atendimento_pago / remarcar_atendimento eram SECURITY
--      DEFINER com grant para anon. A anon key é pública (vai no
--      navegador), então qualquer pessoa chamava criar_atendimento_pago
--      direto no PostgREST e gravava um atendimento "pago" sem pagar.
--   b) A política da fila_gestao era `to authenticated using (true)`:
--      qualquer conta criada no cadastro público lia/editava/apagava a
--      fila (nome + whatsapp de clientes). O mesmo risco vale para
--      atendimentos se a política dela também for "authenticated true"
--      (a política atual dela não está no repo — a consulta 5 mostra).
-- ============================================================================

-- 1. Funções só o servidor (service_role) executa. O site chama todas elas
--    a partir de rotas do servidor; nenhum navegador precisa delas.
revoke execute on function public.criar_atendimento_pago(text, timestamptz, text, text, numeric, numeric, text, text, text)
  from public, anon, authenticated;
revoke execute on function public.anexar_gcal_atendimento(uuid, text, text)
  from public, anon, authenticated;
revoke execute on function public.buscar_atendimento_pago(text)
  from public, anon, authenticated;
revoke execute on function public.remarcar_atendimento(uuid, text, timestamptz, text)
  from public, anon, authenticated;

grant execute on function public.criar_atendimento_pago(text, timestamptz, text, text, numeric, numeric, text, text, text)
  to service_role;
grant execute on function public.anexar_gcal_atendimento(uuid, text, text)
  to service_role;
grant execute on function public.buscar_atendimento_pago(text)
  to service_role;
grant execute on function public.remarcar_atendimento(uuid, text, timestamptz, text)
  to service_role;

-- 2. fila_gestao: só o dono (e-mail exato), não qualquer autenticado.
alter table public.fila_gestao enable row level security;
drop policy if exists "dono gerencia fila" on public.fila_gestao;
create policy "dono gerencia fila"
  on public.fila_gestao
  for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'relaxecomthalyson@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'relaxecomthalyson@gmail.com');

-- 3. atendimentos: troca TODAS as políticas atuais por uma só do dono.
--    O painel (components/gestao-painel.tsx) usa a sessão do dono, então
--    continua funcionando. A remarcação pública e o webhook usam
--    service_role/funções SECURITY DEFINER, que ignoram RLS.
--    ATENÇÃO: se existir outra política legítima nesta tabela (ex.: algo
--    que o ag/sistema de nichos use com outro usuário), NÃO rode este
--    bloco sem adaptar — confira antes com a consulta 5.
alter table public.atendimentos enable row level security;
do $$
declare
  pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'atendimentos'
  loop
    execute format('drop policy if exists %I on public.atendimentos', pol.policyname);
  end loop;
end $$;
create policy "dono gerencia atendimentos"
  on public.atendimentos
  for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'relaxecomthalyson@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'relaxecomthalyson@gmail.com');

-- 4. (manual, painel) Desligar cadastro público — ver passo 4 do cabeçalho.

-- 5. Conferência (rodar depois; não altera nada):
--    a) políticas das duas tabelas — só pode sobrar a do dono:
--       select tablename, policyname, roles, qual, with_check
--       from pg_policies
--       where schemaname = 'public'
--         and tablename in ('atendimentos', 'fila_gestao');
--    b) quem pode executar as funções — anon/authenticated NÃO podem:
--       select p.proname, r.rolname, has_function_privilege(r.rolname, p.oid, 'execute') as pode
--       from pg_proc p
--       cross join (values ('anon'), ('authenticated'), ('service_role')) as r(rolname)
--       where p.pronamespace = 'public'::regnamespace
--         and p.proname in ('criar_atendimento_pago', 'anexar_gcal_atendimento',
--                           'buscar_atendimento_pago', 'remarcar_atendimento')
--       order by p.proname, r.rolname;
--    c) contas existentes — só a do dono deve existir:
--       select email, created_at from auth.users order by created_at;
