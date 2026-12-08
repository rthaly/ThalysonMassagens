-- ============================================================================
-- fila_gestao + remarcação pública — rodar UMA vez no Supabase Dashboard
-- > SQL Editor > New query > colar este arquivo inteiro > Run.
--
-- o que isto cria:
--   1. tabela public.fila_gestao — lista de espera e follow-up do painel
--      de gestão (quem pediu vaga, quem não respondeu e precisa de retorno).
--   2. row level security + política só para o dono autenticado.
--   3. função public.remarcar_atendimento — usada pela remarcação pública
--      do cliente (só ele, com o próprio whatsapp, até 12h antes).
--
-- até rodar este SQL, a fila, o follow-up e a remarcação pública mostram
-- um aviso de configuração no painel e não quebram nada: a camada de dados
-- (lib/fila-gestao.ts) detecta a tabela ausente e devolve lista vazia.
--
-- nada aqui toca na tabela atendimentos existente: nenhuma coluna é criada,
-- alterada ou apagada nela. a única escrita nela é a própria remarcação
-- (data_hora + tag [gcal:...] na obs), feita pela função abaixo.
-- ============================================================================

-- 1. tabela da fila (lista de espera + follow-up)
create table if not exists public.fila_gestao (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('espera', 'followup')),
  nome text not null,
  whatsapp text not null,
  sessao text not null,
  data_desejada date,
  hora_desejada text,
  enviado boolean not null default false,
  resolvido boolean not null default false,
  obs text not null default '',
  criado_em timestamptz not null default now()
);

-- 2. row level security ligada
alter table public.fila_gestao enable row level security;

-- 3. só o dono autenticado gerencia a fila. sem acesso para anon.
drop policy if exists "dono gerencia fila" on public.fila_gestao;
create policy "dono gerencia fila"
  on public.fila_gestao
  for all
  to authenticated
  using (true)
  with check (true);

-- 4. remarcação pública pelo cliente.
--    regras: atendimento precisa existir e estar 'marcado'; o whatsapp
--    informado precisa ser o mesmo do atendimento (só os dígitos);
--    a nova data precisa ser pelo menos 12h no futuro (remarcação grátis
--    só até 12h antes). devolve os dados antigos para o painel poder
--    cancelar o evento antigo do Google Calendar e criar o novo.
create or replace function public.remarcar_atendimento(
  p_id uuid,
  p_whatsapp text,
  p_nova_data_hora timestamptz,
  p_novo_gcal_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old timestamptz;
  v_old_gcal text;
  v_obs text;
  v_cliente text;
  v_sessao text;
  v_valor numeric;
  v_sinal numeric;
  v_whatsapp text;
  v_status text;
  v_nova_obs text;
begin
  select data_hora, obs, cliente, sessao, valor, sinal, whatsapp, status
    into v_old, v_obs, v_cliente, v_sessao, v_valor, v_sinal, v_whatsapp, v_status
    from public.atendimentos
    where id = p_id;

  if not found then
    raise exception 'atendimento não encontrado';
  end if;

  if v_status <> 'marcado' then
    raise exception 'este atendimento não pode ser remarcado';
  end if;

  -- compara só os dígitos, dos dois lados (com ou sem ddd, com ou sem 55)
  if regexp_replace(coalesce(v_whatsapp, ''), '\D', '', 'g')
     <> regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g') then
    raise exception 'whats não confere';
  end if;

  if p_nova_data_hora < now() + interval '12 hours' then
    raise exception 'remarcação só até 12h antes';
  end if;

  -- id do evento google guardado na tag [gcal:xxx] dentro da obs
  v_old_gcal := substring(coalesce(v_obs, '') from '\[gcal:([a-zA-Z0-9_-]+)\]');

  if p_novo_gcal_id is null or p_novo_gcal_id = '' then
    -- sem evento novo: só remove a tag antiga, sem deixar tag vazia
    v_nova_obs := regexp_replace(coalesce(v_obs, ''), '\s*\[gcal:[a-zA-Z0-9_-]+\]\s*', ' ', 'g');
    v_nova_obs := btrim(v_nova_obs);
  elsif v_old_gcal is not null then
    -- troca a tag antiga pela nova, mantendo o resto da obs
    v_nova_obs := regexp_replace(coalesce(v_obs, ''), '\[gcal:[a-zA-Z0-9_-]+\]', '[gcal:' || p_novo_gcal_id || ']');
  else
    -- não havia tag: concatena no fim da obs
    v_nova_obs := case
      when coalesce(v_obs, '') = '' then '[gcal:' || p_novo_gcal_id || ']'
      else v_obs || E'\n[gcal:' || p_novo_gcal_id || ']'
    end;
  end if;

  update public.atendimentos
    set data_hora = p_nova_data_hora,
        obs = v_nova_obs
    where id = p_id;

  return jsonb_build_object(
    'ok', true,
    'old_data_hora', v_old,
    'old_gcal_id', v_old_gcal,
    'cliente', v_cliente,
    'sessao', v_sessao,
    'valor', v_valor,
    'sinal', v_sinal
  );
end;
$$;

grant execute on function public.remarcar_atendimento(uuid, text, timestamptz, text)
  to anon, authenticated;
