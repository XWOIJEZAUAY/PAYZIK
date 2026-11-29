-- PAYZIK - Clients marchand + scan QR carte client.
-- Non destructif : ajoute une RPC de résolution de code et lie automatiquement
-- le porteur d'une carte générale à la boutique lors d'un paiement réel.

-- ============================================================
-- 1) Résolution d'un QR client par un marchand du réseau.
--    SECURITY DEFINER : le marchand ne peut pas SELECT la carte d'un client
--    (RLS cards_select_scoped), mais doit pouvoir la vérifier en caisse.
-- ============================================================
create or replace function public.find_card_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_card public.cards%rowtype;
  v_owner_name text;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not (public.payzik_role('merchant') or public.payzik_is_admin()) then
    raise exception 'seller_role_required' using errcode = '42501';
  end if;

  select c.*
    into v_card
    from public.cards c
    where upper(btrim(c.code)) = upper(btrim(p_code))
      and c.status = 'active'
    limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'card_not_found');
  end if;

  select p.name into v_owner_name
    from public.profiles p
    where p.id = v_card.owner_id;

  return jsonb_build_object(
    'ok', true,
    'card', jsonb_build_object(
      'id', v_card.id,
      'code', v_card.code,
      'name', coalesce(v_card.name, v_owner_name, 'Carte PAYZIK'),
      'owner_id', v_card.owner_id,
      'owner_name', v_owner_name,
      'balance_dh', v_card.balance_dh,
      'card_type', v_card.card_type,
      'shop_id', v_card.shop_id,
      'status', v_card.status
    )
  );
end $$;

revoke all on function public.find_card_by_code(text) from public, anon;
grant execute on function public.find_card_by_code(text) to authenticated;

-- ============================================================
-- 1bis) Liste réelle des clients des boutiques du marchand, avec identité.
--       SECURITY DEFINER car la RLS profiles ne laisse pas encore le marchand
--       lire les profils liés (pas de FK PostgREST shop_clients -> profiles).
-- ============================================================
create or replace function public.list_shop_clients()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_rows jsonb;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not (public.payzik_role('merchant') or public.payzik_is_admin()) then
    raise exception 'seller_role_required' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sc.id,
        'shop_id', sc.shop_id,
        'client_id', sc.client_id,
        'status', sc.status,
        'linked_at', sc.linked_at,
        'profile', case
          when p.id is null then null
          else jsonb_build_object('id', p.id, 'name', p.name, 'phone', p.phone)
        end
      )
      order by sc.linked_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.shop_clients sc
  left join public.profiles p on p.id = sc.client_id
  where public.payzik_can_manage_shop(sc.shop_id)
    and sc.status <> 'blocked';

  return v_rows;
end $$;

revoke all on function public.list_shop_clients() from public, anon;
grant execute on function public.list_shop_clients() to authenticated;

-- ============================================================
-- 2) Paiement initié par le marchand : lie aussi le client à la boutique.
-- ============================================================
create or replace function public.pay_general_card(
  p_card text,
  p_shop uuid,
  p_amount numeric,
  p_reference text default null,
  p_idempotency_key text default null
)
returns jsonb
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
  if not (public.payzik_role('merchant') or public.payzik_is_admin()) then
    raise exception 'seller_role_required' using errcode = '42501';
  end if;
  perform public.payzik_assert_amount(p_amount);

  if not public.payzik_can_manage_shop(p_shop) then
    raise exception 'shop_forbidden' using errcode = '42501';
  end if;
  if not public.payzik_eligible_shop(p_shop) then
    raise exception 'shop_not_network_eligible' using errcode = '42501';
  end if;

  select * into v_card from public.cards c where c.id = p_card for update;
  if not found then
    raise exception 'card_not_found' using errcode = '22023';
  end if;
  if v_card.card_type <> 'general' then
    raise exception 'not_general_card' using errcode = '22023';
  end if;
  if v_card.status <> 'active' or v_card.owner_id is null then
    raise exception 'card_invalid' using errcode = '42501';
  end if;
  if v_card.balance_dh < p_amount then
    raise exception 'insufficient_funds' using errcode = '22023';
  end if;

  insert into public.shop_clients (shop_id, client_id, linked_by, status)
  values (p_shop, v_card.owner_id, auth.uid(), 'active')
  on conflict (shop_id, client_id)
  do update set status = 'active', linked_by = auth.uid();

  v_tx := public.payzik_insert_tx(
    v_card.owner_id, p_shop, p_card, 'general_card_payment', p_amount,
    'card', p_reference, 'Paiement carte générale réseau', p_idempotency_key
  );

  if v_tx is null then
    select ct.id into v_tx
    from public.card_transactions ct
    where ct.created_by = auth.uid() and ct.idempotency_key = p_idempotency_key;
    select c.balance_dh into v_balance from public.cards c where c.id = p_card;

    return jsonb_build_object(
      'ok', true, 'duplicate', true,
      'transaction_id', v_tx, 'balance_dh', v_balance
    );
  end if;

  insert into public.shop_ledger (shop_id, transaction_id, direction, amount, description)
  values (p_shop, v_tx, 'credit', p_amount, 'Règlement carte générale PAYZIK');

  update public.cards
  set balance_dh = balance_dh - p_amount
  where id = p_card and balance_dh >= p_amount
  returning balance_dh into v_balance;

  if v_balance is null then
    raise exception 'insufficient_funds' using errcode = '22023';
  end if;

  perform public.payzik_audit(
    'general_card_payment', p_shop, v_card.owner_id, 'card', p_card,
    jsonb_build_object('transaction_id', v_tx, 'amount_dh', p_amount)
  );

  return jsonb_build_object(
    'ok', true, 'transaction_id', v_tx,
    'balance_dh', v_balance, 'status', 'completed'
  );
end $$;

-- ============================================================
-- 3) Paiement initié par le client : lie aussi le client à la boutique.
-- ============================================================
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
  if exists (
    select 1 from public.shop_clients sc
    where sc.shop_id = p_shop
      and sc.client_id = v_card.owner_id
      and sc.status = 'blocked'
  ) then
    raise exception 'client_relation_blocked' using errcode = '42501';
  end if;

  insert into public.shop_clients (shop_id, client_id, linked_by, status)
  values (p_shop, v_card.owner_id, auth.uid(), 'active')
  on conflict (shop_id, client_id)
  do update set status = 'active', linked_by = auth.uid();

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

revoke all on function public.pay_general_card(text, uuid, numeric, text, text) from public, anon;
revoke all on function public.pay_with_general_card(text, uuid, numeric, text, text) from public, anon;
grant execute on function public.pay_general_card(text, uuid, numeric, text, text) to authenticated;
grant execute on function public.pay_with_general_card(text, uuid, numeric, text, text) to authenticated;
