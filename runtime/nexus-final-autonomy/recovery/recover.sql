set local lock_timeout='2s';
set local statement_timeout='20s';
do $guard$
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0))
  or exists(select from marketplace116a.jobs where status in ('queued','running'))
  or exists(select from marketplace116.automation where enabled and operation not in ('Financial retrieval','Order retrieval'))
 then raise exception 'Automation lease or active writer'; end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_ad_document'
   and md5(pg_get_functiondef(oid))='fc2213a9b9b1f1a21064962224858e2f' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_ad_document';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_assert_import'
   and md5(pg_get_functiondef(oid))='ca20d3e4af8b5cc3d0be37b2833357d0' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_assert_import';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_claimed'
   and md5(pg_get_functiondef(oid))='9fd134f485cb4f65656c003293a26f18' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_claimed';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_fee_plan'
   and md5(pg_get_functiondef(oid))='58fb6f29826520573298bbaf6e5b1aa5' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_fee_plan';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_finance_document_plan'
   and md5(pg_get_functiondef(oid))='b222a5a6ec44450d051913bb66ec2545' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_finance_document_plan';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_halt'
   and md5(pg_get_functiondef(oid))='1289fd628e5712c738528e6b2f82b46f' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_halt';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_refund_plan'
   and md5(pg_get_functiondef(oid))='23aff70e1ffcabcea463014629a19cc5' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_refund_plan';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='autonomy_verify_save'
   and md5(pg_get_functiondef(oid))='46e03c7b2dc83d1ef72d9b69729ade19' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: autonomy_verify_save';end if;
 if (select count(*) from pg_proc where pronamespace='marketplace116a'::regnamespace and proname='claim_due'
   and md5(pg_get_functiondef(oid))='cdcc494d28ede86e4b63ee38f31a411a' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: claim_due';end if;
 if (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname='marketplace116a_autonomy_finance'
   and md5(pg_get_functiondef(oid))='457450bf38834c1fed3bff0333ba465c' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: marketplace116a_autonomy_finance';end if;
 if (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname='marketplace116a_autonomy_import'
   and md5(pg_get_functiondef(oid))='a7ff03c8a879bfd631b3bcc546c2d173' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: marketplace116a_autonomy_import';end if;
 if (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname='marketplace116a_job'
   and md5(pg_get_functiondef(oid))='71cd30c92dfe33bb79ad22f08ac8e96e' and proowner='postgres'::regrole)<>1
 then raise exception 'Recovery drift: marketplace116a_job';end if;
end $guard$;
CREATE OR REPLACE FUNCTION marketplace116a.claim_due(clock_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare found_job uuid; due marketplace116.automation%rowtype; stale record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0)) then return null;end if;
 for stale in update marketplace116a.jobs j set status='retry',finished_at=clock_at,code='Lease expired'
   where j.status in ('queued','running') and j.lease_until<=clock_at returning j.operation loop
  update marketplace116.automation a set last_error='Work lease expired',failures=a.failures+1,
   next_due=case when a.enabled then clock_at+make_interval(mins=>least(60,5*(1<<least(4,a.failures)))) end
   where a.operation=stale.operation;
 end loop;
 select a.* into due from marketplace116.automation a
  join marketplace116a.capabilities c using(operation)
  where a.enabled and a.operation in ('Order retrieval','Financial retrieval','Financial reconciliation','Order import') and a.next_due<=clock_at
   and exists(select 1 from marketplace116.connection where env='production' and expires_at>clock_at)
   and exists(select 1 from public.admin_members where user_id=c.authorizer)
   and not exists(select 1 from marketplace116a.jobs j where j.operation=a.operation and j.status in ('queued','running'))
  order by a.next_due,a.operation limit 1 for update of a skip locked;
 if not found then return null;end if;
 insert into marketplace116a.jobs(operation,due_at,lease_until,status)
 values(due.operation,due.next_due,clock_at+interval '3 minutes','queued') on conflict do nothing returning id into found_job;
 return found_job;
end $function$;

CREATE OR REPLACE FUNCTION public.marketplace116a_job(p_job uuid, p_action text, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare j marketplace116a.jobs%rowtype; pref marketplace116.automation%rowtype; approver uuid; success boolean;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found then return null;end if;
 select * into pref from marketplace116.automation where operation=j.operation for update;
 if p_action='begin' then
  if j.status<>'queued' or j.lease_until<now() then return null;end if;
  select c.authorizer into approver from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation;
  if not pref.enabled or approver is null or not exists(select 1 from marketplace116.connection where env='production' and expires_at>now()) then
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Eligibility changed' where id=p_job;
   return null;
  end if;
  update marketplace116a.jobs set status='running',started_at=now() where id=p_job;
  return jsonb_build_object('operation',j.operation,'actor',approver);
 elsif p_action='finish' then
  if j.status<>'running' then return null;end if;
  success:=p_code='OK';
  update marketplace116a.jobs set status=case when success then 'succeeded' else 'retry' end,
    finished_at=now(),code=left(p_code,80) where id=p_job;
  update marketplace116.automation set last_success=case when success then now() else last_success end,
    last_error=case when not success then left(p_code,80) end,failures=case when success then 0 else failures+1 end,
    next_due=case when enabled then now()+make_interval(mins=>case when success then minutes else greatest(minutes,least(60,5*(1<<least(4,failures)))) end) end
   where operation=j.operation;
  return 'true';
 end if;
 raise exception 'Unsupported job action';
end $function$;

CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_import(p_job uuid, p_subject text, p_created_at timestamp with time zone, p_observed_at timestamp with time zone, p_proof jsonb, p_catalogue jsonb, p_mappings jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '2s'
 SET statement_timeout TO '20s'
AS $function$
declare j marketplace116a.jobs%rowtype; actor uuid; seller text; ref text; request_id uuid; ticket_id uuid; opened jsonb; result jsonb; catalogue jsonb; mappings jsonb;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation<>'Order import' or j.status<>'running' or j.lease_until<=clock_timestamp()+interval '20 seconds' then raise exception 'Active import lease required' using errcode='42501';end if;
 perform 1 from marketplace116.automation a where a.operation=j.operation and a.enabled for share;
 if not found then raise exception 'Import disabled' using errcode='42501';end if;
 select c.authorizer into actor from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation for share of c,a;
 if actor is null then raise exception 'Current import capability required' using errcode='42501';end if;
 select c.subject into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if seller is null or seller is distinct from p_subject then raise exception 'Verified seller required' using errcode='42501';end if;
 if p_observed_at is null or p_created_at is null or p_observed_at not between clock_timestamp()-interval '2 minutes' and clock_timestamp()+interval '10 seconds' or p_created_at not between p_observed_at-interval '7 days' and p_observed_at then raise exception 'Fresh bounded order observation required' using errcode='22023';end if;
 if jsonb_typeof(p_proof) is distinct from 'object' or octet_length(p_proof::text)>50000 or p_proof->>'mode' is distinct from 'new' or p_proof->>'refund' is distinct from '0' or p_proof->'dispatch' is distinct from '{}'::jsonb or p_proof#>>'{order,channel}' is distinct from 'EBAY' or p_proof#>>'{order,orderDate}' is distinct from ((p_created_at at time zone 'Europe/London')::date)::text or p_proof#>>'{document,feesComplete}' is distinct from 'false' then raise exception 'Only a fresh new unrefunded sale is eligible' using errcode='22023';end if;
 ref:=p_proof#>>'{order,externalReference}';
 if ref is null or ref!~'^[A-Za-z0-9!_-]{1,80}$' then raise exception 'Exact external reference required' using errcode='22023';end if;
 request_id:=md5('autonomy-import:'||p_job::text||':'||ref)::uuid;
 ticket_id:=md5('autonomy-ticket:'||p_job::text||':'||ref)::uuid;
 if p_proof#>>'{order,requestId}' is distinct from request_id::text then raise exception 'Import request identity mismatch' using errcode='22023';end if;
 if jsonb_typeof(p_proof->'keys') is distinct from 'array' or jsonb_array_length(p_proof->'keys')<1 or exists(select from jsonb_array_elements_text(p_proof->'keys') k where k!~'^[a-f0-9]{64}$') then raise exception 'Buyer privacy identity unavailable' using errcode='22023';end if;
 lock table marketplace116.catalogue,marketplace116.mapping in share mode;
 lock table marketplace116a.privacy_events in share row exclusive mode;
 if exists(select from marketplace116a.privacy_events where (outcome is null or outcome='pending_review')) then raise exception 'Privacy review pending' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.listing,t.sku),'[]'::jsonb) into catalogue from marketplace116.catalogue t;
 select coalesce(jsonb_agg(to_jsonb(t)-'subject'),'[]'::jsonb) into mappings from marketplace116.mapping t where t.env='production' and t.subject=seller;
 if jsonb_typeof(p_catalogue) is distinct from 'array' or catalogue is distinct from p_catalogue or jsonb_typeof(p_mappings) is distinct from 'array' or jsonb_array_length(mappings)>250 or jsonb_array_length(mappings)<>jsonb_array_length(p_mappings) or not(mappings@>p_mappings and p_mappings@>mappings) then raise exception 'Product mappings changed; retrieve again' using errcode='40001';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 opened:=public.marketplace116c_import_attempts(actor,seller,'open',jsonb_build_array(jsonb_build_object('requestId',request_id,'ref',ref,'stock','deduct')),null,null);
 if jsonb_typeof(opened) is distinct from 'array' or jsonb_array_length(opened)<>1 then raise exception 'Import receipt unavailable';end if;
 if opened#>>'{0,state}' is distinct from 'pending' then return opened->0;end if;
 if (select count(*) from marketplace116.activity a where a.action='autonomy-order-import' and a.data->>'job'=p_job::text)>=5 then raise exception 'Import batch bound reached' using errcode='22023';end if;
 if j.lease_until<=clock_timestamp()+interval '15 seconds' then raise exception 'Import lease expiring' using errcode='42501';end if;
 if not public.marketplace116b_stage_commercial(actor,ticket_id,seller,p_proof) then raise exception 'Commercial ticket unavailable';end if;
 result:=public.marketplace116c_commit_import(request_id,ticket_id);
 if result->>'state' not in ('imported','existing','failed') or result->>'state' is null then raise exception 'Final import receipt unavailable';end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-order-import',jsonb_build_object('job',p_job,'state',result->>'state','code',result->>'code'));
 return result;
end $function$;

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_fee_plan(p_clock timestamp with time zone)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, transaction_id text, amount bigint, document jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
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
 and not exists(select from marketplace116a.privacy_events p where (p.outcome is null or p.outcome='pending_review') or o.id=any(p.matched_orders))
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

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_finance_document_plan(p_clock timestamp with time zone, p_order uuid DEFAULT NULL::uuid)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, document jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE o record; ev jsonb; candidate jsonb; count_out int:=0;
BEGIN
 IF EXISTS(SELECT 1 FROM marketplace116a.privacy_events p WHERE p.outcome IS NULL OR p.outcome='pending_review') THEN RETURN; END IF;
 FOR o IN
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,fee.document AS fee_document
  FROM public.orders a JOIN public.order_financial_records f ON f.order_id=a.id
  JOIN marketplace116.link l ON l.order_id=a.id AND l.env='production' AND l.ref=a.external_reference
  JOIN marketplace116.connection c ON c.env=l.env AND c.subject=l.subject AND c.expires_at>p_clock
  LEFT JOIN marketplace116a.autonomy_fee_plan(p_clock) fee ON fee.order_id=a.id AND fee.revision=f.revision AND fee.basis=f.order_basis_hash
  WHERE (p_order IS NULL OR a.id=p_order) AND a.sales_channel='EBAY' AND a.currency='GBP' AND a.payment_status='paid' AND coalesce(a.refunded_pence,0)=0
   AND f.document->>'currency'='GBP' AND f.order_basis_hash=public.command63_finance_basis(a)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.order_archive x WHERE x.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM watchtower_b.test_orders t WHERE t.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.privacy_events p WHERE a.id=ANY(p.matched_orders))
   AND EXISTS(SELECT 1 FROM marketplace116a.buyer_links b WHERE b.order_id=a.id)
   AND (fee.order_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(f.document->'lines')='array' THEN f.document->'lines' ELSE '[]'::jsonb END) x WHERE x->>'costState'='unknown')
    OR f.document#>>'{costs,shipping,state}'='unknown' OR f.document#>>'{costs,packaging,state}'='unknown')
  ORDER BY (fee.order_id IS NOT NULL) DESC,a.order_date NULLS LAST,a.id LIMIT 100
 LOOP
  candidate:=coalesce(o.fee_document,o.prior);
  BEGIN
   ev:=public.command63_financial_evidence(o.id);
   IF ev->>'orderBasisHash'=o.bas THEN candidate:=marketplace116a.autonomy_cost_document(candidate,ev);END IF;
  EXCEPTION WHEN OTHERS THEN
   -- Preserve the narrow proven fee plan even when optional cost evidence is unavailable.
   candidate:=coalesce(o.fee_document,o.prior);
  END;
  IF candidate IS DISTINCT FROM o.prior THEN
   order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;RETURN NEXT;count_out:=count_out+1;
   IF count_out>=10 THEN RETURN;END IF;
  END IF;
 END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_finance(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '1s'
 SET statement_timeout TO '15s'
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
 if exists(select from marketplace116a.privacy_events p where (p.outcome is null or p.outcome='pending_review')) then raise exception 'Privacy review pending' using errcode='42501';end if;
 -- Stable read across the bounded cost plan and canonical save; contention defers the job.
 lock table ironclad69.order_average_cost,ironclad69.batches,ironclad69.receipts,ironclad69.purchase_orders,ironclad69.purchase_lines,ironclad69.opening_evidence,public.components,public.assemblies,public.inventory,quartermaster79.packing,quartermaster79.postage_evidence,quartermaster79.historical_packaging in share mode;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 for item in select * from marketplace116a.autonomy_finance_document_plan(clock_timestamp()) loop
  if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
  examined:=examined+1;
  begin
   perform 1 from public.orders where id=item.order_id for share;
   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   select * into current_item from marketplace116a.autonomy_finance_document_plan(clock_timestamp(),item.order_id) p where p.order_id=item.order_id;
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

drop function marketplace116a.autonomy_refund_plan(timestamptz,text,text,bigint,jsonb);
drop function marketplace116a.autonomy_verify_save(uuid,bigint,uuid,text,jsonb,jsonb);
drop function marketplace116a.autonomy_ad_document(timestamptz,text,text,jsonb);
drop function marketplace116a.autonomy_claimed(text);
drop function marketplace116a.autonomy_assert_import(uuid,uuid,text,text,bigint,jsonb);
drop function marketplace116a.autonomy_halt(text,uuid,text);
