-- Install the tested private readiness readers only.
set local lock_timeout='2s';set local statement_timeout='25s';
do $gate$ begin
 if (select count(*) from supabase_migrations.schema_migrations)<>104 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '40448b079043b6bdc013b8d621cecf28' then raise exception 'Ledger changed';end if;
 if md5(pg_get_functiondef('ironclad69.nexus_stock(text)'::regprocedure))<>'a888bf7c100798b049187ee21deb3211' or md5(pg_get_functiondef('public.aftercare_dispatch_at(jsonb)'::regprocedure))<>'8c0f5b53eef4a8c8dc3cf13f6017c8df' then raise exception 'Reader dependency changed';end if;
 if to_regprocedure('marketplace116a.autonomy_stock_readiness(timestamptz)') is not null or to_regprocedure('marketplace116a.autonomy_dispatch_readiness(timestamptz)') is not null then raise exception 'Reader already present';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.inventory,ironclad69.batches,marketplace116.catalogue,marketplace116.mapping,marketplace116.link,marketplace116.observed_dispatch,quartermaster79.packing,marketplace116.automation,marketplace116a.capabilities,marketplace116a.jobs in share mode;
do $guard$ begin
 if exists(select from marketplace116.automation where enabled and operation not in ('Order retrieval','Financial retrieval')) or exists(select from marketplace116a.jobs where status in ('queued','running')) then raise exception 'Unexpected commercial operation or active job';end if;
end $guard$;
create temporary table external_readiness_before(name text primary key,hash text) on commit drop;
do $capture$ declare t text;h text;begin
 for t in select name from (values ('public.orders'),('public.order_financial_records'),('public.inventory'),('ironclad69.batches'),('marketplace116.catalogue'),('marketplace116.mapping'),('marketplace116.link'),('marketplace116.observed_dispatch'),('quartermaster79.packing'),('marketplace116.automation'),('marketplace116a.capabilities'),('marketplace116a.jobs')) v(name) loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',t::regclass) into h;
 insert into pg_temp.external_readiness_before values(t,h);
 end loop;
end $capture$;
-- Read-only stock and dispatch candidates. No external mutation, capability or
-- commercial allocation is created by these private routines.
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_stock_readiness(p_clock timestamptz)
RETURNS TABLE(listing text,sku text,target text,units_per_offer integer,available_units bigint,shared_offers bigint,website_shared boolean,stock_state text,provider_identity text,blockers text[])
LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 with seller as (
  select subject from marketplace116.connection where env='production' and expires_at>p_clock
 ), pool as (
  select c.target,count(*) n from marketplace116.catalogue c group by c.target
 ), mapped as (
  select c.*,p.n,coalesce(i.active,false) active,coalesce(i.individually,false) or exists(
    select from public.assembly_bom b join public.assemblies a on a.id=b.assembly_id and a.active where b.component_id=c.target
  ) shared,ironclad69.nexus_stock(c.target) stock,
  (select count(*) from marketplace116a.variations v join seller s on s.subject=v.subject
   where v.env='production' and v.listing=c.listing and lower(v.sku)=lower(c.sku)) variations,
  (select count(*) from marketplace116.mapping m join seller s on s.subject=m.subject
    where m.env='production' and m.listing=c.listing and lower(m.sku)=lower(c.sku)) overrides,
  (select count(*) from marketplace116.catalogue cc where lower(cc.sku)=lower(c.sku)) sku_uses
  from marketplace116.catalogue c join pool p on p.target=c.target left join public.components i on i.id=c.target
 )
 select m.listing,m.sku,m.target,m.units,
  case when m.stock->>'reservationIntegrity'='consistent' and m.stock->>'balanceDelta'='0' and m.stock->>'available'~'^[0-9]+$'
       then (m.stock->>'available')::bigint end,
  m.n,m.shared,coalesce(m.stock->>'coverage','missing'),
  case when m.variations=1 then 'historical-variation-only' when m.variations>1 then 'ambiguous' else 'not-verified' end,
  array_remove(array[
   case when not exists(select from seller) then 'seller-consent' end,
   case when not m.active then 'inactive-component' end,
   case when m.stock->>'reservationIntegrity' is distinct from 'consistent' or m.stock->>'available' is null then 'reservation-integrity' end,
   case when m.stock->>'balanceDelta' is distinct from '0' then 'physical-pool-unreconciled' end,
   case when m.units<>1 or coalesce(m.issue,'')<>'' then 'controlled-measured-offer' end,
   case when m.n>1 then 'shared-marketplace-pool' end,
   case when m.shared then 'shared-website-pool' end,
   case when m.sku_uses>1 or m.variations>1 or m.overrides>0 then 'mapping-identity-review' end,
   'live-listing-model-and-quantity-required',
   'write-scope-required'
  ]::text[],null)
 from mapped m order by m.target,m.listing,m.sku
$function$;
REVOKE ALL ON FUNCTION marketplace116a.autonomy_stock_readiness(timestamptz) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_dispatch_readiness(p_clock timestamptz)
RETURNS TABLE(order_id uuid,reference text,shipped_at timestamptz,blockers text[])
LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 with candidates as (
 select o.id,o.reference,o.payment_status,o.paid_at,o.fulfillment_applied_at,o.refunded_pence,o.external_reference,o.items,o.dispatch_details,
   public.aftercare_dispatch_at(o.status_history) shipped,
   (select count(*) from marketplace116.link l join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>p_clock
    where l.env='production' and l.order_id=o.id and l.ref=o.external_reference) link_count,
   (select l.evidence from marketplace116.link l join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>p_clock
    where l.env='production' and l.order_id=o.id and l.ref=o.external_reference limit 1) evidence,
   (select count(*) from marketplace116.observed_dispatch d join marketplace116.link l on l.env=d.env and l.subject=d.subject and l.ref=d.ref
    where l.order_id=o.id and d.fulfilled) observed_fulfilled,
   (select count(*) from quartermaster79.packing p where p.order_id=o.id and p.state='packed') packed,
   (select count(*) from quartermaster79.packing p where p.order_id=o.id and p.state='packed' and nullif(btrim(p.tracking),'') is not null
      and p.tracking=o.dispatch_details->>'tracking_reference') tracking_match
 from public.orders o where o.sales_channel='EBAY' and o.status in ('dispatched','completed')
  and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
  and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 ), recent as (
 select * from candidates where shipped between p_clock-interval '7 days' and p_clock
 )
 select r.id,r.reference,r.shipped,array_remove(array[
   case when r.payment_status<>'paid' or r.paid_at is null or r.fulfillment_applied_at is null or coalesce(r.refunded_pence,0)<>0 then 'payment-review' end,
   case when r.link_count<>1 then 'seller-order-link' end,
   case when jsonb_typeof(r.evidence) is distinct from 'array' or jsonb_array_length(case when jsonb_typeof(r.evidence)='array' then r.evidence else '[]'::jsonb end) not between 1 and 10
     or jsonb_typeof(r.items) is distinct from 'array' or exists(
        select from jsonb_array_elements(case when jsonb_typeof(r.evidence)='array' then r.evidence else '[]'::jsonb end) e
        where coalesce(e->>'id','')!~'^[A-Za-z0-9!_-]{1,80}$' or coalesce(e->>'qty','')!~'^[1-9][0-9]?$'
     ) then 'line-identity-review' end,
   case when r.observed_fulfilled>0 then 'already-observed-fulfilled' end,
   case when r.packed<>1 then 'single-packed-parcel-evidence' end,
   case when nullif(btrim(r.dispatch_details->>'carrier'),'') is null or nullif(btrim(r.dispatch_details->>'tracking_reference'),'') is null
      or r.tracking_match<>1 then 'verified-carrier-tracking-required' end,
   'fresh-provider-fulfilment-read-required',
   'write-scope-required'
 ]::text[],null)
 from recent r order by r.shipped,r.reference
$function$;
REVOKE ALL ON FUNCTION marketplace116a.autonomy_dispatch_readiness(timestamptz) FROM PUBLIC,anon,authenticated,service_role;

do $verify$ declare b record;h text;begin
 for b in select * from pg_temp.external_readiness_before loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',b.name::regclass) into h;
 if h is distinct from b.hash then raise exception 'Existing rows changed: %',b.name;end if;
 end loop;
 if exists(select from marketplace116a.autonomy_stock_readiness(now()) where cardinality(blockers)=0) or exists(select from marketplace116a.autonomy_dispatch_readiness(now()) where cardinality(blockers)=0) then raise exception 'Write authority inferred';end if;
 if exists(select from pg_proc p where p.oid in ('marketplace116a.autonomy_stock_readiness(timestamptz)'::regprocedure,'marketplace116a.autonomy_dispatch_readiness(timestamptz)'::regprocedure) and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute') or p.prosecdef)) then raise exception 'Private reader ACL';end if;
end $verify$;
