-- PAYZIK - Carte générale : recharge et paiement réels.
-- Non destructif : remplace deux RPC et en ajoute une. Aucune donnée supprimée.

-- 1) Une carte générale peut être rechargée auprès d'une boutique du réseau.
create or replace function public.request_shop_card_recharge(
  p_shop uuid,
  p_card text,
  p_amount numeric
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_card public.cards%rowtype;
  v_request uuid;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  perform public.payzik_assert_amount(p_amount);

  select * into v_card from public.cards c where c.id = p_card for update;
  if not found then
    raise exception 'card_not_found' using errcode = '22023';
  end if;
  if v_card.owner_id is distinct from auth.uid() then
    raise exception 'card_not_owned' using errcode = '42501';
  end if;
  if v_card.status <> 'active' then
    raise exception 'card_blocked' using errcode = '42501';
  end if;

  if v_card.card_type = 'shop' then
    if v_card.shop_id is null or v_card.shop_id <> p_shop then
      raise exception 'shop_mismatch' using errcode = '22023';
    end if;
  elsif v_card.card_type = 'general' then
    if not public.payzik_eligible_shop(p_shop) then
      raise exception 'shop_not_network_eligible' using errcode = '42501';
    end if;
  else
    raise exception 'invalid_card_type' using errcode = '22023';
  end if;

  if not exists (select 1 from public.shops s where s.id = p_shop and s.is_active) then
    raise exception 'shop_not_found' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.recharge_requests r
    where r.client_id = auth.uid()
      and r.shop_id = p_shop
      and r.card_id = p_card
      and r.status = 'pending'
  ) then
    raise exception 'pending_request_exists' using errcode = '23505';
  end if;

  insert into public.recharge_requests (client_id, shop_id, card_id, amount)
  values (auth.uid(), p_shop, p_card, p_amount)
  returning id into v_request;

  perform public.payzik_audit(
    'recharge_requested', p_shop, auth.uid(), 'card', p_card,
    jsonb_build_object('request_id', v_request, 'amount_dh', p_amount, 'card_type', v_card.card_type)
  );

  return jsonb_build_object('ok', true, 'request_id', v_request, 'status', 'pending');
end $$;

-- 1bis) Le trigger d'intégrité doit accepter les cartes générales du client.
create or replace function public.recharge_requests_insert_integrity()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_card public.cards%rowtype;
begin
  perform public.payzik_assert_amount(new.amount);

  select * into v_card from public.cards c where c.id = new.card_id;
  if not found then
    raise exception 'card_not_found' using errcode = '22023';
  end if;
  if v_card.owner_id is distinct from new.client_id then
    raise exception 'card_request_mismatch' using errcode = '42501';
  end if;
  if v_card.card_type = 'shop' then
    if v_card.shop_id is distinct from new.shop_id then
      raise exception 'card_request_mismatch' using errcode = '42501';
    end if;
  elsif v_card.card_type <> 'general' then
    raise exception 'card_request_mismatch' using errcode = '42501';
  end if;
  if coalesce(new.status, 'pending') <> 'pending' then
    raise exception 'request_status_must_be_pending' using errcode = '22023';
  end if;
  return new;
end $$;

-- 2) Validation : cohérence carte/demande et libellé de transaction correct.
create or replace function public.validate_shop_recharge_request(
  p_request uuid
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_req public.recharge_requests%rowtype;
  v_card public.cards%rowtype;
  v_tx uuid;
  v_balance numeric;
  v_type text;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  select * into v_req from public.recharge_requests r where r.id = p_request for update;
  if not found then
    raise exception 'request_not_found' using errcode = '22023';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'request_not_pending' using errcode = '22023';
  end if;
  if not public.payzik_can_manage_shop(v_req.shop_id) then
    raise exception 'shop_forbidden' using errcode = '42501';
  end if;

  select * into v_card from public.cards c where c.id = v_req.card_id for update;
  if not found then
    raise exception 'card_not_found' using errcode = '22023';
  end if;
  if v_card.status <> 'active' then
    raise exception 'card_blocked' using errcode = '42501';
  end if;
  if v_card.card_type = 'shop' and v_card.shop_id is distinct from v_req.shop_id then
    raise exception 'shop_mismatch' using errcode = '22023';
  end if;
  if v_card.card_type = 'general' and v_card.owner_id is distinct from v_req.client_id then
    raise exception 'card_not_owned' using errcode = '42501';
  end if;

  v_type := case when v_card.card_type = 'general' then 'general_card_recharge' else 'shop_card_recharge' end;

  insert into public.shop_clients (shop_id, client_id, linked_by, status)
  values (v_req.shop_id, v_req.client_id, auth.uid(), 'active')
  on conflict (shop_id, client_id) do update set status = 'active', linked_by = auth.uid();

  v_tx := public.payzik_insert_tx(
    v_req.client_id, v_req.shop_id, v_req.card_id, v_type, v_req.amount,
    'cash', null, 'Recharge validée par le commerçant', 'recharge-request-' || v_req.id::text
  );

  if v_tx is null then
    select ct.id into v_tx
    from public.card_transactions ct
    where ct.created_by = auth.uid()
      and ct.idempotency_key = 'recharge-request-' || v_req.id::text;
    select c.balance_dh into v_balance from public.cards c where c.id = v_req.card_id;
  else
    update public.cards
    set balance_dh = balance_dh + v_req.amount
    where id = v_req.card_id
    returning balance_dh into v_balance;
  end if;

  update public.recharge_requests
  set status = 'validated',
      validated_by = auth.uid(),
      validated_at = now()
  where id = p_request;

  perform public.payzik_audit(
    'shop_recharge_validated', v_req.shop_id, v_req.client_id, 'card', v_req.card_id,
    jsonb_build_object('request_id', p_request, 'transaction_id', v_tx, 'amount_dh', v_req.amount)
  );

  return jsonb_build_object(
    'ok', true, 'request_id', p_request, 'transaction_id', v_tx, 'balance_dh', v_balance
  );
end $$;

-- 3) Paiement réel par le porteur d'une carte générale.
create or replace function public.pay_with_general_card(
  p_card text,
  p_shop uuid,
  p_amount numeric,
  p_reference text default null,
  p_idempotency_key text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_card public.cards%rowtype;
  v_tx uuid;
  v_balance numeric;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  perform public.payzik_assert_amount(p_amount);

  select * into v_card from public.cards c where c.id = p_card for update;
  if not found then
    raise exception 'card_not_found' using errcode = '22023';
  end if;
  if v_card.card_type <> 'general' then
    raise exception 'not_general_card' using errcode = '22023';
  end if;
  if v_card.owner_id is distinct from auth.uid() then
    raise exception 'card_not_owned' using errcode = '42501';
  end if;
  if v_card.status <> 'active' then
    raise exception 'card_blocked' using errcode = '42501';
  end if;
  if not public.payzik_eligible_shop(p_shop) then
    raise exception 'shop_not_network_eligible' using errcode = '42501';
  end if;
  if v_card.balance_dh < p_amount then
    raise exception 'insufficient_funds' using errcode = '22023';
  end if;

  v_tx := public.payzik_insert_tx(
    v_card.owner_id, p_shop, p_card, 'general_card_payment', p_amount,
    'card', p_reference, 'Paiement carte générale PAYZIK', p_idempotency_key
  );

  if v_tx is null then
    select ct.id into v_tx
    from public.card_transactions ct
    where ct.created_by = auth.uid() and ct.idempotency_key = p_idempotency_key;
    select c.balance_dh into v_balance from public.cards c where c.id = p_card;
    return jsonb_build_object(
      'ok', true, 'duplicate', true, 'transaction_id', v_tx, 'balance_dh', v_balance
    );
  end if;

  insert into public.shop_ledger (shop_id, transaction_id, direction, amount, description)
  values (p_shop, v_tx, 'credit', p_amount, 'Règlement carte générale PAYZIK');

  update public.cards
  set balance_dh = balance_dh - p_amount
  where id = p_card
  returning balance_dh into v_balance;

  perform public.payzik_audit(
    'general_card_payment', p_shop, auth.uid(), 'card', p_card,
    jsonb_build_object('transaction_id', v_tx, 'amount_dh', p_amount)
  );

  return jsonb_build_object(
    'ok', true, 'duplicate', false, 'transaction_id', v_tx, 'balance_dh', v_balance
  );
end $$;

revoke all on function public.request_shop_card_recharge(uuid, text, numeric) from public, anon;
revoke all on function public.validate_shop_recharge_request(uuid) from public, anon;
revoke all on function public.pay_with_general_card(text, uuid, numeric, text, text) from public, anon;

grant execute on function public.request_shop_card_recharge(uuid, text, numeric) to authenticated;
grant execute on function public.validate_shop_recharge_request(uuid) to authenticated;
grant execute on function public.pay_with_general_card(text, uuid, numeric, text, text) to authenticated;
