-- WELCOME IV. Public offer visibility only. Eligibility, reservations, prices
-- and campaign administration continue through the existing authorities.
BEGIN;
CREATE FUNCTION public.welcome_offer_available()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $welcome$
  SELECT pg_catalog.count(*) = 1
     AND pg_catalog.count(*) FILTER (WHERE
           r.code = 'APPARITION10'
       AND r.kind = 'offer'
       AND r.state = 'active'
       AND r.starts_at IS NULL AND r.ends_at IS NULL
       AND r.priority = 0
       AND r.name = 'Apparition Welcome Offer'
       AND r.description = '10% off eligible first direct order merchandise, verified email required. Cannot be combined with other offers.'
       -- Compare canonical JSONB text to reject extra conditions and fractional
       -- encodings such as 1000.0 that the integer-only price rule cannot use.
       AND r.data::text = '{
         "all":true, "products":[], "categories":[], "exclude":[],
         "stacking":"exclusive",
         "tiers":[{"minimum":1,"type":"percent","value":1000}]
       }'::pg_catalog.jsonb::text
     ) = 1
  FROM coronation122b.rules AS r
  WHERE pg_catalog.upper(pg_catalog.btrim(r.code)) = 'APPARITION10'
    AND r.state IS DISTINCT FROM 'archived';
$welcome$;
REVOKE ALL ON FUNCTION public.welcome_offer_available() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.welcome_offer_available() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
