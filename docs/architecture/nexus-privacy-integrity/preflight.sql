-- NEXUS privacy integrity: read-only aggregate preflight.
-- No identity values, hashes, vault secrets, customer content or commercial writes.
-- Zero current matches is NOT evidence that the backlog can safely be closed.
with pending as (
 select outcome, arrived_at, cardinality(identity_keys) as key_count,
        coalesce(cardinality(matched_orders),0)>0 as recorded_match,
        exists(select 1 from marketplace116a.buyer_links b
               where b.identity_key=any(e.identity_keys)) as current_match,
        identity_secret is not null as has_identity_reference
 from marketplace116a.privacy_events e
 where outcome is null or outcome='pending_review'
), orders as (
 select o.id, (coalesce(o.customer,'{}'::jsonb)<>'{}'::jsonb or
 coalesce(o.delivery,'{}'::jsonb)<>'{}'::jsonb) as has_personal_fields,
 (select count(distinct b.identity_key) from marketplace116a.buyer_links b
  where b.order_id=o.id) as key_count
 from public.orders o where upper(o.sales_channel)='EBAY'
), guards as (
 select n.nspname as schema_name,p.proname as routine,
 md5(pg_get_functiondef(p.oid)) as definition_md5,
 p.prosecdef as security_definer, p.proacl::text as acl,
 position('pending_review' in p.prosrc)>0 as mentions_pending_review
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='marketplace116a' and p.proname='autonomy_fee_plan')
 or (n.nspname='public' and p.proname in
 ('marketplace116a_activate_local','marketplace116a_admin',
 'marketplace116a_autonomy_finance','marketplace116a_autonomy_import'))
)
select jsonb_build_object(
 'pending', (select count(*) from pending),
 'oldest', (select min(arrived_at) from pending),
 'newest', (select max(arrived_at) from pending),
 'legacy_null', (select count(*) from pending where outcome is null),
 'recorded_matches', (select count(*) from pending where recorded_match),
 'current_matches', (select count(*) from pending where current_match),
 'retained_identity_references',(select count(*) from pending where has_identity_reference),
 'notification_key_counts',(select coalesce(jsonb_agg(to_jsonb(s) order by key_count),'[]'::jsonb)
 from (select key_count,count(*) as events from pending group by key_count) s),
 'ebay_orders',(select count(*) from orders),
 'personal_fields_without_links',(select count(*) from orders where has_personal_fields and key_count=0),
 'order_key_counts',(select coalesce(jsonb_agg(to_jsonb(s) order by key_count),'[]'::jsonb)
 from (select key_count,count(*) as orders from orders group by key_count) s),
 'guard_inventory',(select jsonb_agg(to_jsonb(g) order by schema_name,routine) from guards g),
 'automation',(select jsonb_agg(jsonb_build_object('operation',operation,'enabled',enabled,
 'minutes',minutes,'last_success',last_success,'failures',failures) order by operation)
 from marketplace116.automation)
) as privacy_preflight;
