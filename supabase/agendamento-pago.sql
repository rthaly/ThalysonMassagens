-- ============================================================================
-- supabase/agendamento-pago.sql — rodar UMA vez no Supabase Dashboard
-- > SQL Editor > New query > colar este arquivo inteiro > Run.
--
-- o que isto cria (mesmo modelo de `remarcar_atendimento` em
-- supabase/fila-gestao.sql — cliente anon + SECURITY DEFINER, sem
-- service role e sem tocar nas políticas RLS existentes):
--
--   1. public.criar_atendimento_pago — insert idempotente do atendimento
--      pago. Se já existir atendimento com a tag [mp:<payment_id>] na obs,
--      devolve o existente (id + gcal_id, se já tiver evento) sem duplicar.
--      A obs nasce com as tags [mp:<payment_id>] e [sinal:ok].
--   2. public.anexar_gcal_atendimento — anexa (ou troca) a tag
--      [gcal:<event_id>] na obs do atendimento, provando posse com o
--      payment id (mesmo modelo do whatsapp no remarcar: só quem conhece
--      o payment id do Mercado Pago consegue mexer na linha).
--   3. public.buscar_atendimento_pago — leitura: devolve o atendimento
--      (id + gcal_id) de um payment id, ou id null se o webhook ainda
--      não criou. É o que a rota GET /api/checkout/[paymentId]/agendamento
--      consulta p/ a página só afirmar "horário é teu" depois que o
--      atendimento existe de verdade.
--
-- sem rodar este SQL, lib/agendamento-pago.ts lança
-- "Não foi possível registrar o agendamento pago." (erro 42883 do
-- Postgres, função inexistente) — o webhook deve tratar isso como erro
-- 500 e deixar o Mercado Pago retentar. A rota de leitura /agendamento
-- responde 503 nesse caso (nunca 500).
--
-- nada aqui altera a tabela atendimentos: nenhuma coluna é criada,
-- alterada ou apagada. a única escrita é o insert do agendamento pago
-- e a tag [gcal:...] na obs.
-- ============================================================================

-- 1. insert idempotente do agendamento pago.
create or replace function public.criar_atendimento_pago(
  p_sessao text,
  p_data_hora timestamptz,
  p_cliente text,
  p_whatsapp text,
  p_valor numeric,
  p_sinal numeric,
  p_pagamento text,
  p_cupom text,
  p_payment_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_obs text;
  v_gcal text;
begin
  if p_payment_id is null or p_payment_id !~ '^[A-Za-z0-9_-]{1,64}$' then
    raise exception 'payment id inválido';
  end if;

  -- idempotência: o mesmo pagamento do Mercado Pago nunca cria dois
  -- atendimentos, mesmo com o webhook retentando. o charset restrito do
  -- payment id impede curingas no LIKE.
  select id, obs into v_id, v_obs
    from public.atendimentos
    where obs like '%[mp:' || p_payment_id || ']%'
    order by data_hora desc
    limit 1;

  if found then
    v_gcal := substring(coalesce(v_obs, '') from '\[gcal:([a-zA-Z0-9_-]+)\]');
    return jsonb_build_object('ok', true, 'id', v_id, 'ja_existia', true, 'gcal_id', v_gcal);
  end if;

  insert into public.atendimentos (data_hora, cliente, whatsapp, sessao, valor, sinal, pagamento, cupom, obs, status)
  values (
    p_data_hora,
    p_cliente,
    p_whatsapp,
    p_sessao,
    p_valor,
    p_sinal,
    p_pagamento,
    coalesce(p_cupom, ''),
    '[mp:' || p_payment_id || ']' || E'\n[sinal:ok]',
    'marcado'
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'ja_existia', false, 'gcal_id', null);
end;
$$;

grant execute on function public.criar_atendimento_pago(text, timestamptz, text, text, numeric, numeric, text, text, text)
  to anon, authenticated;

-- 2. anexa a tag [gcal:...] depois que o evento é criado no Google.
create or replace function public.anexar_gcal_atendimento(
  p_id uuid,
  p_payment_id text,
  p_gcal_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_obs text;
  v_nova_obs text;
begin
  if p_gcal_id is null or p_gcal_id !~ '^[a-zA-Z0-9_-]{5,1024}$' then
    raise exception 'evento inválido';
  end if;

  select obs into v_obs from public.atendimentos where id = p_id;
  if not found then
    raise exception 'atendimento não encontrado';
  end if;

  -- prova de posse: só quem conhece o payment id pode anexar o evento
  -- a este atendimento (mesmo modelo do whatsapp no remarcar).
  if position('[mp:' || p_payment_id || ']' in coalesce(v_obs, '')) = 0 then
    raise exception 'payment id não confere';
  end if;

  if position('[gcal:' in coalesce(v_obs, '')) > 0 then
    v_nova_obs := regexp_replace(coalesce(v_obs, ''), '\[gcal:[a-zA-Z0-9_-]+\]', '[gcal:' || p_gcal_id || ']');
  else
    v_nova_obs := case
      when coalesce(v_obs, '') = '' then '[gcal:' || p_gcal_id || ']'
      else v_obs || E'\n[gcal:' || p_gcal_id || ']'
    end;
  end if;

  update public.atendimentos set obs = v_nova_obs where id = p_id;

  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;

grant execute on function public.anexar_gcal_atendimento(uuid, text, text)
  to anon, authenticated;

-- 3. busca o atendimento de um pagamento (leitura p/ a página).
create or replace function public.buscar_atendimento_pago(
  p_payment_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_obs text;
  v_gcal text;
begin
  if p_payment_id is null or p_payment_id !~ '^[A-Za-z0-9_-]{1,64}$' then
    raise exception 'payment id inválido';
  end if;

  -- mesmo LIKE de criar_atendimento_pago: a tag [mp:<payment_id>] na obs
  -- é o que liga o pagamento ao atendimento. o charset restrito do
  -- payment id impede curingas no LIKE.
  select id, obs into v_id, v_obs
    from public.atendimentos
    where obs like '%[mp:' || p_payment_id || ']%'
    order by data_hora desc
    limit 1;

  if not found then
    return jsonb_build_object('ok', true, 'id', null, 'gcal_id', null);
  end if;

  v_gcal := substring(coalesce(v_obs, '') from '\[gcal:([a-zA-Z0-9_-]+)\]');
  return jsonb_build_object('ok', true, 'id', v_id, 'gcal_id', v_gcal);
end;
$$;

grant execute on function public.buscar_atendimento_pago(text)
  to anon, authenticated;
