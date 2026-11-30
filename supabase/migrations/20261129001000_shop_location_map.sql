-- PAYZIK — Migration additive : localisation obligatoire des boutiques + carte publique.
-- Aucune donnée existante n'est supprimée ni backfillée. Les boutiques sans coordonnées
-- restent en base mais sont exclues de la carte publique.

alter table public.shops
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists neighbourhood text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'shops_latitude_range' and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops
      add constraint shops_latitude_range
      check (latitude is null or (latitude >= -90 and latitude <= 90));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'shops_longitude_range' and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops
      add constraint shops_longitude_range
      check (longitude is null or (longitude >= -180 and longitude <= 180));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'shops_coordinates_paired' and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops
      add constraint shops_coordinates_paired
      check ((latitude is null) = (longitude is null));
  end if;
end $$;

create index if not exists shops_public_map_idx
  on public.shops (city, neighbourhood)
  where in_network and is_active and latitude is not null and longitude is not null;

create or replace function public.payzik_guard_shop_location()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.in_network
     and (new.latitude is null or new.longitude is null)
     and (
       tg_op = 'INSERT'
       or old.in_network is distinct from new.in_network
       or new.latitude is distinct from old.latitude
       or new.longitude is distinct from old.longitude
     ) then
    raise exception 'location_required_for_publication' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists payzik_guard_shop_location on public.shops;
create trigger payzik_guard_shop_location
before insert or update of in_network, latitude, longitude on public.shops
for each row execute function public.payzik_guard_shop_location();

create or replace function public.payzik_public_map_shops(
  p_city text default null,
  p_neighbourhood text default null
)
returns table (
  id uuid,
  shop_name text,
  category text,
  city text,
  address text,
  neighbourhood text,
  image text,
  latitude double precision,
  longitude double precision
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    s.id,
    s.shop_name,
    (
      select p.category
      from public.products p
      where p.shop_id = s.id and nullif(btrim(coalesce(p.category, '')), '') is not null
      group by p.category
      order by count(*) desc, p.category asc
      limit 1
    ) as category,
    s.city,
    s.address,
    s.neighbourhood,
    s.image,
    s.latitude,
    s.longitude
  from public.shops s
  where s.in_network
    and s.is_active
    and s.latitude is not null
    and s.longitude is not null
    and (nullif(btrim(coalesce(p_city, '')), '') is null or s.city ilike '%' || btrim(p_city) || '%')
    and (
      nullif(btrim(coalesce(p_neighbourhood, '')), '') is null
      or s.neighbourhood ilike '%' || btrim(p_neighbourhood) || '%'
    )
  order by s.shop_name asc;
$$;

revoke all on function public.payzik_public_map_shops(text, text) from public, anon;
grant execute on function public.payzik_public_map_shops(text, text) to anon, authenticated;
-- 4) Onboarding avec position commerciale et intention de publication explicite.
create or replace function public.payzik_complete_onboarding(
  p_role text,
  p_name text default null,
  p_phone text default null,
  p_city text default null,
  p_address text default null,
  p_responsible text default null,
  p_image text default null,
  p_shop_name text default null,
  p_shop_city text default null,
  p_shop_address text default null,
  p_shop_phone text default null,
  p_shop_image text default null,
  p_premium boolean default false,
  p_shop_latitude double precision default null,
  p_shop_longitude double precision default null,
  p_shop_neighbourhood text default null,
  p_publish boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_p public.profiles%rowtype;
  v_email text;
  v_shop_id uuid;
  v_shop_name text;
  v_created boolean := false;
  v_publish boolean := coalesce(p_publish, false);
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('merchant', 'customer') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if (p_shop_latitude is null) <> (p_shop_longitude is null) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if p_shop_latitude is not null
     and (abs(p_shop_latitude) > 90 or abs(p_shop_longitude) > 180) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if v_publish and (p_shop_latitude is null or p_shop_longitude is null) then
    raise exception 'location_required_for_publication' using errcode = '22023';
  end if;

  select coalesce(u.email, '') into v_email from auth.users u where u.id = v_uid;

  select * into v_p from public.profiles where id = v_uid for update;
  if not found then
    insert into public.profiles (
      id, email, name, role, premium, onboarding_completed,
      phone, city, address, responsible_name, image
    ) values (
      v_uid, v_email,
      coalesce(nullif(btrim(p_name), ''), 'Utilisateur'),
      p_role, coalesce(p_premium, false), false,
      nullif(btrim(p_phone), ''), nullif(btrim(p_city), ''),
      nullif(btrim(p_address), ''), nullif(btrim(p_responsible), ''), p_image
    )
    on conflict (id) do nothing;
    select * into v_p from public.profiles where id = v_uid for update;
  end if;

  if coalesce(v_p.onboarding_completed, false) then
    update public.profiles
    set
      name = coalesce(nullif(btrim(v_p.name), ''), nullif(btrim(p_name), ''), name),
      phone = coalesce(v_p.phone, nullif(btrim(p_phone), '')),
      city = coalesce(v_p.city, nullif(btrim(p_city), '')),
      address = coalesce(v_p.address, nullif(btrim(p_address), '')),
      responsible_name = coalesce(v_p.responsible_name, nullif(btrim(p_responsible), '')),
      image = coalesce(v_p.image, p_image)
    where id = v_uid;
  else
    update public.profiles
    set
      role = p_role,
      premium = coalesce(p_premium, false),
      name = coalesce(nullif(btrim(p_name), ''), nullif(btrim(v_p.name), ''), name),
      phone = coalesce(nullif(btrim(p_phone), ''), v_p.phone),
      city = coalesce(nullif(btrim(p_city), ''), v_p.city),
      address = coalesce(nullif(btrim(p_address), ''), v_p.address),
      responsible_name = coalesce(nullif(btrim(p_responsible), ''), v_p.responsible_name),
      image = coalesce(p_image, v_p.image),
      onboarding_completed = true
    where id = v_uid;
  end if;

  select * into v_p from public.profiles where id = v_uid;

  if v_p.role = 'merchant' then
    v_shop_name := nullif(btrim(coalesce(p_shop_name, v_p.name || ' boutique')), '');
    if v_shop_name is null then
      raise exception 'invalid_shop_name' using errcode = '22023';
    end if;

    select s.id into v_shop_id
    from public.shops s
    where s.owner_user_id = v_uid
      and lower(btrim(s.shop_name)) = lower(v_shop_name)
    order by s.created_at asc
    limit 1;

    if v_shop_id is null then
      insert into public.shops (
        owner_user_id, shop_name, city, address, phone, responsible_name, image,
        latitude, longitude, neighbourhood,
        verified, in_network, is_active
      ) values (
        v_uid, v_shop_name,
        nullif(btrim(p_shop_city), ''), nullif(btrim(p_shop_address), ''),
        nullif(btrim(p_shop_phone), ''), nullif(btrim(p_responsible), ''), p_shop_image,
        p_shop_latitude, p_shop_longitude, nullif(btrim(p_shop_neighbourhood), ''),
        false, v_publish, v_publish
      )
      returning id into v_shop_id;
      v_created := true;
    else
      update public.shops
      set
        city = coalesce(city, nullif(btrim(p_shop_city), '')),
        address = coalesce(address, nullif(btrim(p_shop_address), '')),
        phone = coalesce(phone, nullif(btrim(p_shop_phone), '')),
        responsible_name = coalesce(responsible_name, nullif(btrim(p_responsible), '')),
        image = coalesce(image, p_shop_image),
        latitude = coalesce(latitude, p_shop_latitude),
        longitude = coalesce(longitude, p_shop_longitude),
        neighbourhood = coalesce(neighbourhood, nullif(btrim(p_shop_neighbourhood), '')),
        in_network = case when p_publish is null then in_network else v_publish end,
        is_active = case when p_publish is null then is_active else v_publish end
      where id = v_shop_id;
    end if;

    insert into public.shop_admins (shop_id, user_id, role, is_active)
    values (v_shop_id, v_uid, 'manager', true)
    on conflict do nothing;

    perform public.payzik_audit(
      case when v_created then 'shop_created' else 'shop_reused' end,
      v_shop_id, v_uid, 'shop', v_shop_id::text,
      jsonb_build_object(
        'shop_name', v_shop_name,
        'published', v_publish,
        'located', p_shop_latitude is not null
      )
    );
  end if;

  perform public.payzik_audit(
    'onboarding_completed', null, v_uid, 'profile', v_uid::text,
    jsonb_build_object('role', v_p.role, 'premium', coalesce(p_premium, false))
  );

  return public.payzik_get_my_profile();
end $$;

drop function if exists public.payzik_complete_onboarding(
  text, text, text, text, text, text, text, text, text, text, text, text, boolean
);
revoke all on function public.payzik_complete_onboarding(
  text, text, text, text, text, text, text, text, text, text, text, text,
  boolean, double precision, double precision, text, boolean
) from public, anon;
grant execute on function public.payzik_complete_onboarding(
  text, text, text, text, text, text, text, text, text, text, text, text,
  boolean, double precision, double precision, text, boolean
) to authenticated;
-- 5) create_shop : get-or-create avec localisation et publication explicite.
create or replace function public.create_shop(
  p_shop_name text,
  p_city text default null,
  p_address text default null,
  p_phone text default null,
  p_responsible text default null,
  p_image text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_neighbourhood text default null,
  p_publish boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id uuid;
  v_name text := nullif(btrim(coalesce(p_shop_name, '')), '');
  v_created boolean := false;
  v_publish boolean := coalesce(p_publish, false);
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if v_name is null then
    raise exception 'invalid_shop_name' using errcode = '22023';
  end if;
  if not (public.payzik_role('merchant') or public.payzik_is_admin()) then
    raise exception 'seller_role_required' using errcode = '42501';
  end if;
  if (p_latitude is null) <> (p_longitude is null) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if p_latitude is not null
     and (abs(p_latitude) > 90 or abs(p_longitude) > 180) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if v_publish and (p_latitude is null or p_longitude is null) then
    raise exception 'location_required_for_publication' using errcode = '22023';
  end if;

  select s.id into v_id
  from public.shops s
  where s.owner_user_id = auth.uid()
    and lower(btrim(s.shop_name)) = lower(v_name)
  order by s.created_at asc
  limit 1;

  if v_id is null then
    insert into public.shops (
      owner_user_id, shop_name, city, address, phone, responsible_name, image,
      latitude, longitude, neighbourhood,
      verified, in_network, is_active
    ) values (
      auth.uid(), v_name,
      nullif(btrim(p_city), ''), nullif(btrim(p_address), ''),
      nullif(btrim(p_phone), ''), nullif(btrim(p_responsible), ''), p_image,
      p_latitude, p_longitude, nullif(btrim(p_neighbourhood), ''),
      false, v_publish, v_publish
    )
    returning id into v_id;
    v_created := true;
  else
    update public.shops
    set
      city = coalesce(city, nullif(btrim(p_city), '')),
      address = coalesce(address, nullif(btrim(p_address), '')),
      phone = coalesce(phone, nullif(btrim(p_phone), '')),
      responsible_name = coalesce(responsible_name, nullif(btrim(p_responsible), '')),
      image = coalesce(image, p_image),
      latitude = coalesce(latitude, p_latitude),
      longitude = coalesce(longitude, p_longitude),
      neighbourhood = coalesce(neighbourhood, nullif(btrim(p_neighbourhood), '')),
      in_network = case when p_publish is null then in_network else v_publish end,
      is_active = case when p_publish is null then is_active else v_publish end
    where id = v_id;
  end if;

  insert into public.shop_admins (shop_id, user_id, role, is_active)
  values (v_id, auth.uid(), 'manager', true)
  on conflict do nothing;

  perform public.payzik_audit(
    case when v_created then 'shop_created' else 'shop_reused' end,
    v_id, auth.uid(), 'shop', v_id::text,
    jsonb_build_object('shop_name', v_name, 'published', v_publish)
  );

  return jsonb_build_object('ok', true, 'shop_id', v_id);
end $$;

drop function if exists public.create_shop(text, text, text, text, text, text);
revoke all on function public.create_shop(
  text, text, text, text, text, text, double precision, double precision, text, boolean
) from public, anon;
grant execute on function public.create_shop(
  text, text, text, text, text, text, double precision, double precision, text, boolean
) to authenticated;

-- 6) update_shop : correction de position et publication explicite.
create or replace function public.update_shop(
  p_shop uuid,
  p_shop_name text default null,
  p_city text default null,
  p_address text default null,
  p_phone text default null,
  p_responsible text default null,
  p_image text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_neighbourhood text default null,
  p_publish boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_name text;
  v_new_lat double precision;
  v_new_lng double precision;
begin
  if auth.uid() is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if not public.payzik_can_manage_shop(p_shop) then
    raise exception 'shop_forbidden' using errcode = '42501';
  end if;
  if (p_latitude is null) <> (p_longitude is null) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if p_latitude is not null
     and (abs(p_latitude) > 90 or abs(p_longitude) > 180) then
    raise exception 'invalid_location' using errcode = '22023';
  end if;

  select latitude, longitude into v_new_lat, v_new_lng
  from public.shops where id = p_shop;
  if not found then
    raise exception 'shop_not_found' using errcode = '22023';
  end if;
  v_new_lat := coalesce(p_latitude, v_new_lat);
  v_new_lng := coalesce(p_longitude, v_new_lng);
  if coalesce(p_publish, false) and (v_new_lat is null or v_new_lng is null) then
    raise exception 'location_required_for_publication' using errcode = '22023';
  end if;

  v_name := nullif(btrim(coalesce(p_shop_name, '')), '');

  update public.shops
  set
    shop_name = coalesce(v_name, shop_name),
    city = case when p_city is null then city else nullif(btrim(p_city), '') end,
    address = case when p_address is null then address else nullif(btrim(p_address), '') end,
    phone = case when p_phone is null then phone else nullif(btrim(p_phone), '') end,
    responsible_name = case when p_responsible is null then responsible_name else nullif(btrim(p_responsible), '') end,
    image = coalesce(p_image, image),
    latitude = coalesce(p_latitude, latitude),
    longitude = coalesce(p_longitude, longitude),
    neighbourhood = case when p_neighbourhood is null then neighbourhood else nullif(btrim(p_neighbourhood), '') end,
    in_network = case when p_publish is null then in_network else p_publish end,
    is_active = case when p_publish is null then is_active else p_publish end
  where id = p_shop;

  perform public.payzik_audit(
    'shop_updated', p_shop, auth.uid(), 'shop', p_shop::text,
    jsonb_build_object(
      'shop_name', v_name,
      'located', v_new_lat is not null,
      'published', p_publish
    )
  );

  return jsonb_build_object('ok', true, 'shop_id', p_shop);
end $$;

drop function if exists public.update_shop(uuid, text, text, text, text, text, text);
revoke all on function public.update_shop(
  uuid, text, text, text, text, text, text, double precision, double precision, text, boolean
) from public, anon;
grant execute on function public.update_shop(
  uuid, text, text, text, text, text, text, double precision, double precision, text, boolean
) to authenticated;
