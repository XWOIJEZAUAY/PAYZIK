-- Liste publique de TOUTES les boutiques publiées, géolocalisées ou non.
-- Additif : ne modifie pas la carte publique ni ses contraintes.
-- Champs strictement publics : pas de téléphone, responsable ni owner_user_id.

create or replace function public.payzik_public_shops(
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
    and (nullif(btrim(coalesce(p_city, '')), '') is null or s.city ilike '%' || btrim(p_city) || '%')
    and (
      nullif(btrim(coalesce(p_neighbourhood, '')), '') is null
      or s.neighbourhood ilike '%' || btrim(p_neighbourhood) || '%'
    )
  order by s.shop_name asc;
$$;

revoke all on function public.payzik_public_shops(text, text) from public, anon;
grant execute on function public.payzik_public_shops(text, text) to anon, authenticated;
