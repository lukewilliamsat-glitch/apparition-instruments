-- Exact accepted candidate, source 7e108415663f2c2b2de3ac6123648996a7bac82d; no activation or business changes.
set local lock_timeout='2s';set local statement_timeout='25s';
do $gate$ begin
 if (select count(*) from supabase_migrations.schema_migrations)<>100 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '73792d99f34ddb6a20de69f8aa2f80a1' then raise exception 'Migration drift';end if;
 if md5(pg_get_functiondef('public.marketplace116a_job(uuid,text,text)'::regprocedure))<>'a80e8d2c5cc621d523d57d862bd88ab3' or md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure))<>'e05ceb4dadc1750c71acff9f50868814' then raise exception 'Dependency drift';end if;
 if to_regprocedure('marketplace116a.autonomy_fee_plan(timestamptz)') is not null or to_regprocedure('public.marketplace116a_autonomy_finance(uuid)') is not null then raise exception 'Command already present';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.order_financial_revisions,public.order_financial_requests,public.inventory,ironclad69.batches,marketplace116.automation,marketplace116a.capabilities,marketplace116a.jobs,marketplace116.financial_evidence,marketplace116.link,marketplace116.activity,marketplace116a.privacy_events,marketplace116a.order_archive,watchtower_b.test_orders in share mode;
do $guard$ begin
 if exists(select from marketplace116.automation where operation='Financial reconciliation' and enabled) or exists(select from marketplace116a.capabilities where operation='Financial reconciliation') or exists(select from marketplace116a.jobs where status in ('queued','running')) then raise exception 'Unexpected capability or active job';end if;
end $guard$;
create temporary table autonomy_before(name text primary key,hash text) on commit drop;
do $capture$ declare t text; h text;begin
 for t in select name from (values ('public.orders'),('public.order_financial_records'),('public.order_financial_revisions'),('public.order_financial_requests'),('public.inventory'),('ironclad69.batches'),('marketplace116.automation'),('marketplace116a.capabilities'),('marketplace116a.jobs'),('marketplace116.financial_evidence'),('marketplace116.link'),('marketplace116.activity'),('marketplace116a.privacy_events'),('marketplace116a.order_archive'),('watchtower_b.test_orders')) v(name) loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',t::regclass) into h;
 insert into pg_temp.autonomy_before values(t,h);
 end loop;
end $capture$;
-- AUTONOMY financial reconciliation: bounded, exact-source missing transaction fee only.
-- Existing fees, advertising completeness, postage, stock, and seller associations are never overwritten.
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_fee_plan(p_clock timestamptz)
 RETURNS TABLE(order_id uuid,revision bigint,basis text,transaction_id text,amount bigint,document jsonb)
 LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 select o.id,f.revision,f.order_basis_hash,e.transaction_id,(e.source->>'amount')::bigint,
  jsonb_set(f.document,array['fees',(fee.ordinality-1)::text],
   jsonb_build_object('id',fee.value->>'id','category','marketplace','direction','charge','method','fixed','state','confirmed',
   'actualMinor',(e.source->>'amount')::bigint,'amountMinor',null,'source','Signed eBay Finances evidence · '||e.transaction_id,
   'includes','[]'::jsonb,'base','seller_gross','baseMinor',null,'percentage','','chargeReference','ebay116:marketplace:'||e.transaction_id))
 from public.orders o
 join public.order_financial_records f on f.order_id=o.id
 join marketplace116.link l on l.order_id=o.id and l.env='production' and l.ref=o.external_reference
 join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>p_clock
 join marketplace116.financial_evidence e on e.env=l.env and e.subject=l.subject and e.source->>'ref'=l.ref
 cross join lateral jsonb_array_elements(case when jsonb_typeof(f.document->'fees')='array' then f.document->'fees' else '[]'::jsonb end) with ordinality fee(value,ordinality)
 where o.sales_channel='EBAY' and o.currency='GBP' and o.payment_status='paid' and coalesce(o.refunded_pence,0)=0
 and f.document->>'currency'='GBP' and f.order_basis_hash=public.command63_finance_basis(o)
 and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
 and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 and not exists(select from marketplace116a.privacy_events p where p.outcome is null or o.id=any(p.matched_orders))
 and fee.value->>'category'='marketplace' and fee.value->>'state'='unknown'
 and fee.value->>'direction'='charge' and fee.value->>'method'='fixed'
 and fee.value->>'actualMinor' is null and fee.value->>'amountMinor' is null
 and fee.value->'includes'='[]'::jsonb and coalesce(fee.value->>'id','')<>''
 and (select count(*) from jsonb_array_elements(f.document->'fees') x where x->>'category'='marketplace')=1
 and not exists(select from jsonb_array_elements(f.document->'fees') x where x->>'category'='payment' or (x->'includes')?'marketplace' or (x->'includes')?'payment')
 and e.source->>'type'='Transaction fees' and e.source->>'kind'='SALE' and e.source->>'direction'='CREDIT'
 and e.source->>'id'=e.transaction_id and e.transaction_id~'^[A-Za-z0-9_.:-]{1,120}$'
 and e.attribution_state in ('legacy','verified') and e.observed_at between p_clock-interval '20 minutes' and p_clock
 and case when jsonb_typeof(e.source->'amount')='number' and e.source->>'amount'~'^[0-9]{1,9}$' then (e.source->>'amount')::numeric<=999999999 else false end
 and (select count(*) from marketplace116.financial_evidence v where v.env=e.env and v.subject=e.subject and v.source->>'ref'=l.ref and (v.source->>'type'='Transaction fees' or v.source->>'kind'='SALE'))=1
 order by o.order_date nulls last,o.id
 limit 10;
$function$;
REVOKE ALL ON FUNCTION marketplace116a.autonomy_fee_plan(timestamptz) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_finance(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET lock_timeout TO '1s' SET statement_timeout TO '15s'
AS $function$
declare j marketplace116a.jobs%rowtype; actor uuid; seller text; item record; current_item record; receipt jsonb;
 applied integer:=0; deferred integer:=0; examined integer:=0;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation<>'Financial reconciliation' or j.status<>'running' or j.lease_until<=clock_timestamp() then
  raise exception 'Active reconciliation lease required' using errcode='42501';
 end if;
 perform 1 from marketplace116.automation a where a.operation=j.operation and a.enabled for share;
 if not found then raise exception 'Reconciliation disabled' using errcode='42501';end if;
 select c.authorizer into actor from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation for share of c,a;
 if actor is null then raise exception 'Current capability authorizer required' using errcode='42501';end if;
 select c.subject into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if seller is null then raise exception 'Current seller consent required' using errcode='42501';end if;
 -- Prevent provider evidence, identity and exclusion changes during this short bounded batch.
 lock table marketplace116.financial_evidence,marketplace116.link,marketplace116a.order_archive,watchtower_b.test_orders,marketplace116a.privacy_events in share mode;
 if exists(select from marketplace116a.privacy_events p where p.outcome is null) then raise exception 'Privacy review pending' using errcode='42501';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 for item in select * from marketplace116a.autonomy_fee_plan(clock_timestamp()) loop
  if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
  examined:=examined+1;
  begin
   perform 1 from public.orders where id=item.order_id for share;
   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   select * into current_item from marketplace116a.autonomy_fee_plan(clock_timestamp()) p where p.order_id=item.order_id;
   if not found or current_item.revision<>item.revision or current_item.basis<>item.basis or current_item.document is distinct from item.document then deferred:=deferred+1;continue;end if;
   receipt:=public.command63_financial_save(item.order_id,item.revision,item.basis,md5('autonomy-fee:'||p_job::text||':'||item.order_id::text)::uuid,item.document);
   if receipt->>'outcome'='committed' then applied:=applied+1;else deferred:=deferred+1;end if;
  exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' or check_violation or invalid_parameter_value then
   deferred:=deferred+1;
  end;
 end loop;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-finance-reconciliation',jsonb_build_object('job',p_job,'examined',examined,'applied',applied,'deferred',deferred));
 return jsonb_build_object('examined',examined,'applied',applied,'deferred',deferred);
end $function$;
REVOKE ALL ON FUNCTION public.marketplace116a_autonomy_finance(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marketplace116a_autonomy_finance(uuid) TO service_role;

do $verify$ declare b record; h text;begin
 for b in select * from pg_temp.autonomy_before loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',b.name::regclass) into h;
 if h is distinct from b.hash then raise exception 'Business rows changed: %',b.name;end if;
 end loop;
 if has_function_privilege('anon','public.marketplace116a_autonomy_finance(uuid)','execute') or has_function_privilege('authenticated','public.marketplace116a_autonomy_finance(uuid)','execute') or not has_function_privilege('service_role','public.marketplace116a_autonomy_finance(uuid)','execute') or has_function_privilege('service_role','marketplace116a.autonomy_fee_plan(timestamptz)','execute') then raise exception 'ACL drift';end if;
 if exists(select from marketplace116a.autonomy_fee_plan(now())) then raise exception 'Unexpected live missing-fee candidates; review before installation';end if;
 begin perform public.marketplace116a_autonomy_finance('00000000-0000-0000-0000-000000000000');raise exception 'Unleased execution accepted';exception when insufficient_privilege then null;end;
end $verify$;
