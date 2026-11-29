-- PAYZIK — Notifications serveur, multi-appareils + Web Push.
-- Source de vérité : PostgreSQL. Le localStorage n'est plus utilisé pour les notifications.
-- Non destructif : aucune donnée existante n'est supprimée ni réécrite.

-- ============================================================
-- 1) TABLE DES NOTIFICATIONS
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default extensions.uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'info',
  text text not null,
  read boolean not null default false,
  source_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

-- Une seule notification par événement métier, par utilisateur et par type.
create unique index if not exists notifications_source_uq
  on public.notifications (source_id, user_id, kind)
  where source_id is not null;

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "notifications_insert_own" on public.notifications;
create policy "notifications_insert_own" on public.notifications
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (auth.uid() = user_id);

-- ============================================================
-- 2) ABONNEMENTS WEB PUSH (un appareil = une ligne)
-- ============================================================
create table if not exists public.push_subscriptions (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using (auth.uid() = user_id);

-- Temps réel : chaque appareil connecté reçoit les inserts/updates de ses propres notifications.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ============================================================
-- 3) HELPER D'ÉCRITURE (idempotent)
-- ============================================================
create or replace function public.payzik_notify(
  p_user uuid,
  p_kind text,
  p_text text,
  p_source_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if p_user is null or p_text is null or btrim(p_text) = '' then
    return;
  end if;

  insert into public.notifications (user_id, kind, text, source_id)
  values (p_user, coalesce(nullif(btrim(p_kind), ''), 'info'), btrim(p_text), p_source_id)
  on conflict (source_id, user_id, kind) where source_id is not null do nothing;
end $$;

revoke all on function public.payzik_notify(uuid, text, text, uuid) from public, anon;
grant execute on function public.payzik_notify(uuid, text, text, uuid) to authenticated, service_role;

-- ============================================================
-- 4) TRIGGERS MÉTIER — une action sur un appareil notifie tous les appareils
-- ============================================================

-- 4.1) Transactions carte (paiements, recharges, crédit, remboursement).
create or replace function public.notify_card_transaction()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_shop text;
  v_owner uuid;
  v_amount text := trim(to_char(new.amount, 'FM999999990.00')) || ' DH';
begin
  if new.status is distinct from 'completed' then
    return null;
  end if;
  select s.shop_name, s.owner_user_id into v_shop, v_owner
  from public.shops s where s.id = new.shop_id;

  if new.transaction_type in ('shop_card_recharge', 'general_card_recharge') then
    perform public.payzik_notify(
      new.client_id, 'recharge',
      'Recharge de ' || v_amount || ' effectuée' || coalesce(' chez ' || v_shop, '') || '.',
      new.id
    );
    if v_owner is not null then
      perform public.payzik_notify(
        v_owner, 'recharge',
        'Recharge de ' || v_amount || ' validée pour un client' || coalesce(' chez ' || v_shop, '') || '.',
        new.id
      );
    end if;
  elsif new.transaction_type in ('shop_card_payment', 'general_card_payment') then
    perform public.payzik_notify(
      new.client_id, 'payment',
      'Paiement de ' || v_amount || ' effectué' || coalesce(' chez ' || v_shop, '') || '.',
      new.id
    );
    if v_owner is not null then
      perform public.payzik_notify(
        v_owner, 'payment',
        'Paiement de ' || v_amount || ' reçu' || coalesce(' chez ' || v_shop, '') || '.',
        new.id
      );
    end if;
  else
    perform public.payzik_notify(
      new.client_id, 'credit',
      'Mouvement de ' || v_amount || ' (' || new.transaction_type || ')' || coalesce(' chez ' || v_shop, '') || '.',
      new.id
    );
    if v_owner is not null then
      perform public.payzik_notify(
        v_owner, 'credit',
        'Mouvement de ' || v_amount || ' (' || new.transaction_type || ') enregistré.',
        new.id
      );
    end if;
  end if;

  return null;
end $$;

drop trigger if exists notify_card_transaction on public.card_transactions;
create trigger notify_card_transaction
after insert or update of status on public.card_transactions
for each row execute function public.notify_card_transaction();

-- 4.2) Demandes de recharge (nouvelle demande côté boutique, validation/refus côté client).
create or replace function public.notify_recharge_request()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_shop text;
  v_owner uuid;
  v_amount text := trim(to_char(new.amount, 'FM999999990.00')) || ' DH';
  v_changed boolean := tg_op = 'INSERT' or old.status is distinct from new.status;
begin
  if not v_changed then
    return null;
  end if;

  select s.shop_name, s.owner_user_id into v_shop, v_owner
  from public.shops s where s.id = new.shop_id;

  if new.status = 'pending' then
    if v_owner is not null then
      perform public.payzik_notify(
        v_owner, 'recharge_request_pending',
        'Nouvelle demande de recharge : ' || v_amount || coalesce(' chez ' || v_shop, '') || '.',
        new.id
      );
    end if;
  elsif new.status = 'validated' then
    perform public.payzik_notify(
      new.client_id, 'recharge_request_validated',
      'Demande de recharge validée : ' || v_amount || '.',
      new.id
    );
  elsif new.status = 'rejected' then
    perform public.payzik_notify(
      new.client_id, 'recharge_request_rejected',
      'Demande de recharge refusée' || coalesce(' chez ' || v_shop, '') || '.',
      new.id
    );
  end if;

  return null;
end $$;

drop trigger if exists notify_recharge_request on public.recharge_requests;
create trigger notify_recharge_request
after insert or update of status on public.recharge_requests
for each row execute function public.notify_recharge_request();

-- 4.3) Commandes à préparer.
create or replace function public.notify_prep_order()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_shop text;
  v_owner uuid;
  v_changed boolean := tg_op = 'INSERT' or old.status is distinct from new.status;
  v_label text;
begin
  if not v_changed then
    return null;
  end if;

  select s.shop_name, s.owner_user_id into v_shop, v_owner
  from public.shops s where s.id = new.shop_id;

  if new.status = 'pending' then
    if v_owner is not null then
      perform public.payzik_notify(
        v_owner, 'prep_order_pending',
        'Nouvelle commande à préparer' || coalesce(' chez ' || v_shop, '') || '.',
        new.id
      );
    end if;
  else
    v_label := case new.status
      when 'confirmed' then 'En préparation'
      when 'ready' then 'Prête'
      when 'cancelled' then 'Annulée'
      else new.status
    end;
    perform public.payzik_notify(
      new.client_id, 'prep_order_' || new.status,
      'Commande ' || v_label || coalesce(' chez ' || v_shop, '') || '.',
      new.id
    );
  end if;

  return null;
end $$;

drop trigger if exists notify_prep_order on public.prep_orders;
create trigger notify_prep_order
after insert or update of status on public.prep_orders
for each row execute function public.notify_prep_order();

-- 4.4) Vente à crédit.
create or replace function public.notify_credit_sale()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_shop text;
  v_owner uuid;
  v_amount text := trim(to_char(new.total_dh, 'FM999999990.00')) || ' DH';
begin
  select s.shop_name, s.owner_user_id into v_shop, v_owner
  from public.shops s where s.id = new.shop_id;

  perform public.payzik_notify(
    new.client_id, 'credit_sale',
    'Crédit de ' || v_amount || ' enregistré' || coalesce(' chez ' || v_shop, '') || '.',
    new.id
  );
  if v_owner is not null then
    perform public.payzik_notify(
      v_owner, 'credit_sale',
      'Nouveau crédit de ' || v_amount || ' enregistré pour un client.',
      new.id
    );
  end if;

  return null;
end $$;

drop trigger if exists notify_credit_sale on public.credit_sales;
create trigger notify_credit_sale
after insert on public.credit_sales
for each row execute function public.notify_credit_sale();

-- 4.5) Évaluation boutique (si la migration shop_ratings est appliquée).
create or replace function public.notify_shop_rating()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_shop text;
  v_owner uuid;
begin
  if to_regclass('public.shop_ratings') is null then
    return null;
  end if;

  select s.shop_name, s.owner_user_id into v_shop, v_owner
  from public.shops s where s.id = new.shop_id;

  if v_owner is not null then
    perform public.payzik_notify(
      v_owner, 'shop_rating',
      'Nouvelle évaluation : ' || new.rating || '/5' || coalesce(' pour ' || v_shop, '') || '.',
      new.id
    );
  end if;

  return null;
end $$;

do $$
begin
  if to_regclass('public.shop_ratings') is not null then
    drop trigger if exists notify_shop_rating on public.shop_ratings;
    create trigger notify_shop_rating
    after insert or update of rating on public.shop_ratings
    for each row execute function public.notify_shop_rating();
  end if;
end $$;

-- ============================================================
-- 5) WEB PUSH — dispatch vers l'Edge Function (app fermée)
-- ============================================================
-- Une seule fois, dans le SQL Editor Supabase, remplacer les placeholders :
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/payzik-push', 'payzik_push_url');
--   select vault.create_secret('<service_role_key>', 'payzik_push_key');
-- Les valeurs restent côté serveur et ne sont jamais envoyées au navigateur.
create extension if not exists pg_net with schema extensions;

create or replace function public.payzik_dispatch_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_url text;
  v_key text;
begin
  if to_regclass('vault.decrypted_secrets') is null then
    return null;
  end if;

  select decrypted_secret into v_url
  from vault.decrypted_secrets where name = 'payzik_push_url';
  select decrypted_secret into v_key
  from vault.decrypted_secrets where name = 'payzik_push_key';

  if v_url is null or v_key is null then
    return null;
  end if;

  begin
    perform extensions.net.http_post(
      url := v_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_key
      ),
      body := jsonb_build_object('notification_id', new.id)::text
    );
  exception when others then
    -- Une panne du service push ne doit jamais bloquer l'écriture de la notification.
    null;
  end;

  return null;
end $$;

drop trigger if exists payzik_dispatch_push on public.notifications;
create trigger payzik_dispatch_push
after insert on public.notifications
for each row execute function public.payzik_dispatch_push();
