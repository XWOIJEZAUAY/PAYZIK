-- Évaluations des boutiques : une note par utilisateur et par boutique.
-- À appliquer dans le dashboard Supabase / SQL Editor (le service_role ne permet pas le DDL).
create table if not exists public.shop_ratings (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, user_id)
);

alter table public.shop_ratings enable row level security;

drop policy if exists "shop_ratings_select_all" on public.shop_ratings;
create policy "shop_ratings_select_all" on public.shop_ratings
  for select using (true);

drop policy if exists "shop_ratings_insert_own" on public.shop_ratings;
create policy "shop_ratings_insert_own" on public.shop_ratings
  for insert with check (auth.uid() = user_id);

drop policy if exists "shop_ratings_update_own" on public.shop_ratings;
create policy "shop_ratings_update_own" on public.shop_ratings
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.rate_shop(p_shop_id uuid, p_rating integer)
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_avg numeric;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'invalid_rating' using errcode = '22023';
  end if;

  insert into public.shop_ratings (shop_id, user_id, rating, updated_at)
  values (p_shop_id, v_uid, p_rating, now())
  on conflict (shop_id, user_id)
  do update set rating = excluded.rating, updated_at = now();

  select round(avg(rating)::numeric, 2), count(*)::integer
  into v_avg, v_count
  from public.shop_ratings
  where shop_id = p_shop_id;

  return jsonb_build_object('ok', true, 'rating', v_avg, 'reviews', v_count);
end $$;

revoke all on function public.rate_shop(uuid, integer) from public, anon;
grant execute on function public.rate_shop(uuid, integer) to authenticated;
