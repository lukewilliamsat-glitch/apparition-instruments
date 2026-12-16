set local lock_timeout='2s';
set local statement_timeout='20s';
do $guard$
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0))
  or exists(select from marketplace116a.jobs where status in ('queued','running'))
  or exists(select from marketplace116.automation where enabled and operation not in ('Financial retrieval','Order retrieval'))
 then raise exception 'Automation lease or active writer'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='marketplace116a' and p.proname='claim_due' and md5(pg_get_functiondef(p.oid))='e3644e576f824253f49c099d0d90bb35'
   and p.proowner='postgres'::regrole and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')=false)<>1
 then raise exception 'Source or privilege drift: claim_due'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='marketplace116a_job' and md5(pg_get_functiondef(p.oid))='a80e8d2c5cc621d523d57d862bd88ab3'
   and p.proowner='postgres'::regrole and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')=true)<>1
 then raise exception 'Source or privilege drift: marketplace116a_job'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='marketplace116a_autonomy_import' and md5(pg_get_functiondef(p.oid))='5afa32c6852e72169b629855be5134b8'
   and p.proowner='postgres'::regrole and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')=true)<>1
 then raise exception 'Source or privilege drift: marketplace116a_autonomy_import'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='marketplace116a' and p.proname='autonomy_fee_plan' and md5(pg_get_functiondef(p.oid))='38a4a7aaf3e5f8c12b696dc903b242da'
   and p.proowner='postgres'::regrole and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')=false)<>1
 then raise exception 'Source or privilege drift: autonomy_fee_plan'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='marketplace116a' and p.proname='autonomy_finance_document_plan' and md5(pg_get_functiondef(p.oid))='97ea37c039ac9ce970ed0b06a85beeba'
   and p.proowner='postgres'::regrole and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')=false)<>1
 then raise exception 'Source or privilege drift: autonomy_finance_document_plan'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname='marketplace116a_autonomy_finance' and md5(pg_get_functiondef(p.oid))='b9225da23d79292e08e08863f0b96861'
   and p.proowner='postgres'::regrole and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')=true)<>1
 then raise exception 'Source or privilege drift: marketplace116a_autonomy_finance'; end if;
 if exists(select from pg_proc where pronamespace='marketplace116a'::regnamespace and proname in ('autonomy_halt','autonomy_assert_import','autonomy_claimed','autonomy_ad_document','autonomy_verify_save','autonomy_refund_plan')) then raise exception 'Unexpected helper already present';end if;
end $guard$;
-- Private helpers, called under the existing lease. No grants or new HTTP routes.
create or replace function marketplace116a.autonomy_halt(op text, job_id uuid, reason text)
returns void language plpgsql set search_path='' as $body$
declare approver uuid;
begin
 if op is null or op not in ('Order import','Financial reconciliation')
    or reason is null or reason not in ('integrity','privacy','receipt','lease','authority','repeated-failure')
    or not exists(select from marketplace116a.jobs j where j.id=job_id and j.operation=op)
 then raise exception 'Invalid automation stop' using errcode='22023'; end if;
 select c.authorizer into approver from marketplace116a.capabilities c where c.operation=op;
 update marketplace116.automation a set enabled=false,next_due=null,revision=a.revision+1,
   last_error='Automation stopped for review - '||reason,failures=greatest(a.failures,1)
 where a.operation=op and a.enabled;
 if found and approver is not null then
  insert into marketplace116.activity(actor,env,action,data)
   values(approver,'production','autonomy-safety-stop',jsonb_build_object('operation',op,'job',job_id,'reason',reason));
 end if;
end $body$;
revoke all on function marketplace116a.autonomy_halt(text,uuid,text) from public,anon,authenticated,service_role;

-- Compare the saved bill of materials (not the mutable catalogue) with the
-- physical movement journal in the same transaction. The inventory update
-- holds its row lock through this check. Missing tracking cannot certify a sale.
create or replace function marketplace116a.autonomy_assert_import(
 sale uuid, request_id uuid, seller text, provider_ref text, expected_total bigint, buyer_keys jsonb
) returns void language plpgsql set search_path='' as $body$
declare
 o public.orders%rowtype; f public.order_financial_records%rowtype;
 want record; actual record; pool jsonb; n int:=0; cost jsonb; line jsonb;
begin
 select * into o from public.orders ord where ord.id=sale and ord.request_id=autonomy_assert_import.request_id
  and sales_channel='EBAY' and external_reference=provider_ref and payment_status='paid'
  and currency='GBP' and total_pence=expected_total and fulfillment_applied_at is not null;
 if not found or not exists(select from marketplace116.link l where l.order_id=sale and l.ref=provider_ref
   and l.env='production' and l.subject=seller)
  or exists(select from jsonb_array_elements_text(buyer_keys) k where not exists(
      select from marketplace116a.buyer_links b where b.order_id=sale and b.identity_key=k))
  or jsonb_array_length(o.items) not between 1 and 10
 then raise exception 'Import identity does not reconcile' using errcode='P7101'; end if;
 select * into f from public.order_financial_records where order_id=sale;
 if not found or f.revision<>1 or f.order_basis_hash is distinct from public.command63_finance_basis(o)
  or f.document->'feesComplete' is distinct from 'false'::jsonb
  or not exists(select from public.order_financial_revisions r where r.order_id=sale and r.revision=f.revision
       and r.order_basis_hash=f.order_basis_hash and r.after_document=f.document)
 then raise exception 'Missing initial financial revision' using errcode='P7101'; end if;
 for want in
   select p->>'componentId' as component,sum((p->>'quantity')::bigint*(i->>'quantity')::bigint) units
   from jsonb_array_elements(o.items) i
   cross join lateral jsonb_array_elements(case when i->>'type'='component'
       then jsonb_build_array(jsonb_build_object('componentId',i->>'productId','quantity',1))
       else i#>'{snapshot,stockRequirements}' end) p group by 1 order by 1
 loop
   n:=n+1;
   select count(*) as entries,min(m.delta) as delta,min(m.resulting) as resulting,
     bool_and(m.previous+m.delta=m.resulting and m.resulting>=0) as balanced
   into actual from ironclad69.movements m where m.component_id=want.component
    and m.kind='upstream' and m.created_at=transaction_timestamp();
   pool:=ironclad69.nexus_stock(want.component);
   if want.units is null or want.units<1 or actual.entries<>1 or actual.delta is distinct from -want.units
      or actual.balanced is not true or (pool->>'onHand')::bigint is distinct from actual.resulting
      or (pool->>'balanceDelta')::bigint is distinct from 0
      or pool->>'reservationIntegrity' is distinct from 'consistent'
      or coalesce((pool->>'available')::bigint,-1)<0
   then raise exception 'Physical allocation does not reconcile' using errcode='P7101';end if;
 end loop;
 if n=0 then raise exception 'No physical allocation' using errcode='P7101'; end if;
 -- Verify the document against the existing pre-deduction landed pool.
 -- Missing or incomplete coverage must not create a confirmed acquisition.
 for line in select value from jsonb_array_elements(f.document->'lines') loop
   select value into cost from jsonb_array_elements(ironclad69.average_order_lines(o.items,pg_current_xact_id(),false))
    where 'line-'||(value->>'line_index')=line->>'id' and value->>'component_id'=line->>'productId'
      and value->>'quantity'=line->>'quantity';
   if (cost is null and (line->>'costState' is distinct from 'unknown' or line->>'unitCostMicro' is not null))
    or (cost is not null and (line->>'costState' is distinct from 'confirmed'
       or (line->>'unitCostMicro')::numeric is distinct from (cost->>'unit_micro')::numeric))
   then raise exception 'Acquisition evidence does not reconcile' using errcode='P7101'; end if;
 end loop;
end $body$;
revoke all on function marketplace116a.autonomy_assert_import(uuid,uuid,text,text,bigint,jsonb) from public,anon,authenticated,service_role;

-- New charges require exact transaction identity. Comma-separated legacy
-- signed references also reserve their identities across the entire ledger.
create or replace function marketplace116a.autonomy_claimed(tx text)
returns boolean language sql stable set search_path='' as $body$
 select exists(
  select from public.order_financial_records f
   cross join lateral jsonb_array_elements(f.document->'fees') fee
   where (fee->>'source' like 'Signed eBay Finances evidence · %'
     and tx=any(array(select btrim(id) from regexp_split_to_table(split_part(fee->>'source',' · ',2),',') id)))
   or lower(fee->>'chargeReference') in (lower('ebay116:advertising:'||tx),lower('ebay116:marketplace:'||tx),lower('ebay116:credit:'||tx))
 )
$body$;
revoke all on function marketplace116a.autonomy_claimed(text) from public,anon,authenticated,service_role;

create or replace function marketplace116a.autonomy_ad_document(
 p_clock timestamptz, seller text, ref text, prior jsonb
) returns jsonb language plpgsql stable set search_path='' as $body$
declare e marketplace116.financial_evidence%rowtype; charge jsonb;
begin
 if prior->'feesComplete' is distinct from 'false'::jsonb
  or jsonb_typeof(prior->'fees') is distinct from 'array' or jsonb_array_length(prior->'fees')>=50
  or exists(select from jsonb_array_elements(prior->'fees') x
    where x->>'category'='advertising' or x->'includes'?'advertising' or x->>'id'='ebay116-advertising')
 then return null; end if;
 -- A single canonical signed debit is required. Billing evidence, multiple
 -- debits, credits, mixed categories or conflicts stay on the review path.
 begin
  select a.* into strict e from marketplace116.financial_evidence a
   where a.env='production' and a.subject=seller and a.source->>'ref'=ref and marketplace116.d4_is_ad(a.source);
 exception when no_data_found or too_many_rows then return null; end;
 if (e.attribution_state='verified' and e.attributed_at is not null
     and e.observed_at between p_clock-interval '20 minutes' and p_clock
     and e.source->>'kind'='NON_SALE_CHARGE' and e.source->>'type'='Ad fee'
     and e.source->>'direction'='DEBIT' and e.source->>'id'=e.transaction_id
     and e.transaction_id~'^[A-Za-z0-9_-]{1,120}$'
     and e.source->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
     and e.source->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED')
     and jsonb_typeof(e.source->'amount')='number' and e.source->>'amount'~'^[1-9][0-9]{0,8}$'
     and not marketplace116a.autonomy_claimed(e.transaction_id)) is not true then return null;end if;
 charge:=jsonb_build_object('id','ebay116-advertising','category','advertising','direction','charge','method','fixed',
   'state','confirmed','actualMinor',e.source->'amount','amountMinor',null,
   'source','Signed eBay Finances evidence · '||e.transaction_id,'includes','[]'::jsonb,'base','seller_gross',
   'baseMinor',null,'percentage','','chargeReference','ebay116:advertising:'||e.transaction_id);
 return jsonb_set(prior,'{fees}',(prior->'fees')||jsonb_build_array(charge),false);
end $body$;
revoke all on function marketplace116a.autonomy_ad_document(timestamptz,text,text,jsonb) from public,anon,authenticated,service_role;

-- Only a canonical, fully audited, single-revision advance counts as a save.
create or replace function marketplace116a.autonomy_verify_save(
 p_order uuid, old_revision bigint, request_id uuid, basis text, doc jsonb, receipt jsonb
) returns void language plpgsql set search_path='' as $body$
begin
 if receipt->>'outcome' is distinct from 'committed' or receipt->>'orderId' is distinct from p_order::text
  or receipt->>'requestId' is distinct from request_id::text or receipt->>'revision' is distinct from (old_revision+1)::text
  or receipt->>'orderBasisHash' is distinct from basis or receipt->'document' is distinct from doc
  or not exists(
   select from public.order_financial_records f
    join public.order_financial_revisions r on r.order_id=f.order_id and r.revision=f.revision
    join public.order_financial_requests q on q.actor_id=r.actor_id and q.request_id=r.request_id and q.order_id=f.order_id
    where f.order_id=p_order and f.revision=old_revision+1 and f.document=doc and f.order_basis_hash=basis
    and r.request_id=autonomy_verify_save.request_id and r.after_document=doc and r.order_basis_hash=basis
    and q.result->>'outcome'='committed' and q.result->'document'=doc)
 then raise exception 'Unverified financial receipt' using errcode='P7102'; end if;
end $body$;
revoke all on function marketplace116a.autonomy_verify_save(uuid,bigint,uuid,text,jsonb,jsonb) from public,anon,authenticated,service_role;

-- Projection only. Signed seller debits do not on their own prove buyer
-- refunds. Require a fresh, exact Fulfillment receipt from the worker.
create or replace function marketplace116a.autonomy_refund_plan(
 p_clock timestamptz, p_seller text, p_ref text, p_total bigint, prior jsonb
) returns jsonb language plpgsql stable set search_path='' as $body$
declare
 e marketplace116.financial_evidence%rowtype; sale marketplace116.financial_evidence%rowtype;
 x jsonb; fee jsonb; doc jsonb; credit bigint; gross bigint; occurred timestamptz;
begin
 if prior->'feesComplete' is distinct from 'false'::jsonb or prior->>'currency' is distinct from 'GBP'
  or prior->>'paymentBreakdownBasis' is distinct from 'customer_gross'
  or prior->>'actualPaidMinor' is distinct from p_total::text
  or prior->>'marketplaceTaxMinor' is distinct from '0' or prior->>'marketplaceTaxState' is distinct from 'confirmed'
  or prior->'adjustments' is distinct from '[]'::jsonb
  or coalesce(prior->'settlement','null')<>'null' or coalesce(prior->'returnCostCredit','null')<>'null'
  or exists(select from jsonb_array_elements(prior->'fees') r where r->>'direction'='credit'
      or r->>'category'='payment' or r->'includes' ?| array['marketplace','payment'])
 then return null;end if;
 begin
  select a.* into strict e from marketplace116.financial_evidence a where a.env='production'
   and a.subject=p_seller and a.source->>'ref'=p_ref and (a.source->>'type'='Refund' or a.source->>'kind'='REFUND');
  select a.* into strict sale from marketplace116.financial_evidence a where a.env='production'
   and a.subject=p_seller and a.source->>'ref'=p_ref and (a.source->>'type'='Transaction fees' or a.source->>'kind'='SALE');
  select r into strict fee from jsonb_array_elements(prior->'fees') r where r->>'category'='marketplace';
 exception when no_data_found or too_many_rows then return null; end;
 x:=e.source->'autonomyRefund';
 if (e.observed_at between p_clock-interval '20 minutes' and p_clock and e.attribution_state in ('legacy','verified')
   and e.source->>'type'='Refund' and e.source->>'kind'='REFUND' and e.source->>'direction'='DEBIT'
   and e.source->>'status' in ('PAYOUT','COMPLETED','FUNDS_AVAILABLE_FOR_PAYOUT')
   and jsonb_typeof(e.source->'amount')='number' and e.source->>'amount'~'^[1-9][0-9]{0,8}$'
   and e.source->>'id'=e.transaction_id and e.transaction_id~'^[A-Za-z0-9_-]{1,100}$'
   and x->'version'='1'::jsonb and x->>'transactionId'=e.transaction_id and x->>'refundId'~'^[A-Za-z0-9_-]{1,100}$'
   and x->>'total'=p_total::text and x->>'gross'~'^[1-9][0-9]{0,8}$' and x->>'credit'~'^[0-9]{1,9}$'
   and x->>'at'~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'
   and sale.attribution_state in ('legacy','verified') and sale.source->>'kind'='SALE' and sale.source->>'type'='Transaction fees'
   and sale.source->>'direction'='CREDIT' and sale.source->>'id'=sale.transaction_id
   and sale.source->>'amount'~'^[0-9]{1,9}$' and sale.transaction_id<>e.transaction_id
   and fee->>'state'='confirmed' and fee->>'direction'='charge' and fee->'includes'='[]'::jsonb
   and fee->>'source'='Signed eBay Finances evidence · '||sale.transaction_id
   and fee->>'actualMinor'=sale.source->>'amount' and coalesce(fee->>'id','')<>'') is not true
 then return null; end if;
 gross:=(x->>'gross')::bigint; credit:=(x->>'credit')::bigint; occurred:=(x->>'at')::timestamptz;
 if gross>p_total or gross<>(e.source->>'amount')::bigint+credit or credit>(fee->>'actualMinor')::bigint
   or occurred not between p_clock-interval '7 days' and p_clock or marketplace116a.autonomy_claimed(e.transaction_id)
   or (credit>0 and jsonb_array_length(prior->'fees')>=50)
   or exists(select from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'adjustments') a
     where a->>'id'='ebay116-'||(x->>'refundId') or a->>'source'='Verified eBay Fulfillment evidence · '||(x->>'refundId'))
   or exists(select from marketplace116.financial_evidence z where z.env=e.env and z.subject=e.subject
     and z.transaction_id<>e.transaction_id and z.source#>>'{autonomyRefund,refundId}'=x->>'refundId')
 then return null; end if;
 doc:=jsonb_set(prior,'{adjustments}',jsonb_build_array(jsonb_build_object(
   'id','ebay116-'||(x->>'refundId'),'kind','refund','minor',gross,'state','confirmed',
   'source','Verified eBay Fulfillment evidence · '||(x->>'refundId'))),false);
 if credit>0 then
   doc:=jsonb_set(doc,'{fees}',(doc->'fees')||jsonb_build_array(jsonb_build_object(
    'id','ebay116-credit-'||e.transaction_id,'category','marketplace','direction','credit',
    'reverses',fee->>'id','method','fixed','state','confirmed','actualMinor',credit,'amountMinor',null,
    'source','Signed eBay Finances evidence · '||e.transaction_id,'includes','[]'::jsonb,'base','seller_gross',
    'baseMinor',null,'percentage','','chargeReference','ebay116:credit:'||e.transaction_id)),false);
 end if;
 return jsonb_build_object('document',doc,'amount',gross,'at',occurred,'transaction',e.transaction_id,'credit',credit);
end $body$;
revoke all on function marketplace116a.autonomy_refund_plan(timestamptz,text,text,bigint,jsonb) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION marketplace116a.claim_due(clock_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare found_job uuid; due marketplace116.automation%rowtype; stale record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0)) then return null;end if;
 for stale in update marketplace116a.jobs j set status='retry',finished_at=clock_at,code='Lease expired'
   where j.status in ('queued','running') and j.lease_until<=clock_at returning j.operation,j.id loop
  if stale.operation in ('Order import','Financial reconciliation') then
   perform marketplace116a.autonomy_halt(stale.operation,stale.id,'lease');
   continue;
  end if;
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
  if j.operation in ('Order import','Financial reconciliation') and pref.enabled and
     exists(select from marketplace116a.privacy_events e where e.outcome is null or e.outcome='pending_review') then
   perform marketplace116a.autonomy_halt(j.operation,j.id,'privacy');
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Privacy review pending' where id=j.id;
   return null;
  end if;
  if not pref.enabled or approver is null or not exists(select 1 from marketplace116.connection where env='production' and expires_at>now()) then
   if j.operation in ('Order import','Financial reconciliation') then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'authority');
   end if;
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Eligibility changed' where id=p_job;
   return null;
  end if;
  update marketplace116a.jobs set status='running',started_at=now() where id=p_job;
  return jsonb_build_object('operation',j.operation,'actor',approver);
 elsif p_action='finish' then
  if j.status<>'running' then return null;end if;
  if j.operation in ('Order import','Financial reconciliation') then
   if not pref.enabled then
    p_code:='Writer disabled';
   elsif j.lease_until<=clock_timestamp() then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'lease');p_code:='Expired lease';
   elsif p_code='OK' and j.operation='Financial reconciliation' and not exists(
     select from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation'
      and a.data->>'job'=j.id::text and (a.data->>'examined')::int=(a.data->>'deferred')::int+(a.data->>'applied')::int) then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');p_code:='Missing reconciliation receipt';
   elsif p_code is null or p_code not in ('OK','Provider temporarily unavailable','Provider rate limited') then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'integrity');
   elsif p_code<>'OK' and pref.failures>=2 then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'repeated-failure');
   end if;
   if not exists(select from marketplace116.automation a where a.operation=j.operation and a.enabled) then
    update marketplace116a.jobs set status='cancelled',finished_at=now(),code=left(coalesce(p_code,'Missing outcome'),80) where id=j.id;
    return 'true';
   end if;
  end if;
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
 begin
  result:=public.marketplace116c_commit_import(request_id,ticket_id);
  if result->>'state'='imported' then
   perform marketplace116a.autonomy_assert_import((result->>'id')::uuid,request_id,seller,ref,(p_proof->>'total')::bigint,p_proof->'keys');
   if j.lease_until<=clock_timestamp() then raise exception 'Lease expired during import' using errcode='P7101';end if;
  end if;
 exception when sqlstate 'P7101' or check_violation or invalid_parameter_value or data_exception then
  -- The inner savepoint has reverted the complete commercial transaction.
  update marketplace116a.import_attempts a set state='failed',code='integrity-hold',finished_at=clock_timestamp()
   where a.id=(opened#>>'{0,requestId}')::uuid and a.state='pending' returning marketplace116a.import_attempt_result(a) into result;
  delete from marketplace116a.commercial_tickets t where t.id=ticket_id and t.receipt is null;
 end;
 if result->>'state'='failed' and result->>'code' is distinct from 'stock-busy' then
  perform marketplace116a.autonomy_halt(j.operation,j.id,'integrity');
 end if;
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
 and coalesce(fee.value->>'source','')='' and coalesce(fee.value->>'chargeReference','')=''
 and coalesce(fee.value->>'reverses','')='' and not marketplace116a.autonomy_claimed(e.transaction_id)
 and f.document->'feesComplete'='false'::jsonb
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
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,fee.document AS fee_document, ad.doc AS ad_document
  FROM public.orders a JOIN public.order_financial_records f ON f.order_id=a.id
  JOIN marketplace116.link l ON l.order_id=a.id AND l.env='production' AND l.ref=a.external_reference
  JOIN marketplace116.connection c ON c.env=l.env AND c.subject=l.subject AND c.expires_at>p_clock
  LEFT JOIN marketplace116a.autonomy_fee_plan(p_clock) fee ON fee.order_id=a.id AND fee.revision=f.revision AND fee.basis=f.order_basis_hash
  LEFT JOIN LATERAL (select marketplace116a.autonomy_ad_document(p_clock,c.subject,l.ref,
      coalesce(fee.document,f.document)) as doc offset 0) ad on true
  WHERE (p_order IS NULL OR a.id=p_order) AND a.sales_channel='EBAY' AND a.currency='GBP' AND a.payment_status='paid' AND coalesce(a.refunded_pence,0)=0
   AND f.document->>'currency'='GBP' AND f.order_basis_hash=public.command63_finance_basis(a)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.order_archive x WHERE x.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM watchtower_b.test_orders t WHERE t.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.privacy_events p WHERE a.id=ANY(p.matched_orders))
   AND EXISTS(SELECT 1 FROM marketplace116a.buyer_links b WHERE b.order_id=a.id)
   AND a.status<>'cancelled'
   AND NOT EXISTS(SELECT FROM marketplace116.financial_evidence e WHERE e.env=l.env AND e.subject=l.subject
    AND e.source->>'ref'=l.ref AND (e.attribution_state='conflict' OR e.source->>'kind'='REFUND'
      OR (marketplace116.d4_is_ad(e.source) AND e.source->>'direction'='CREDIT')))
   AND (ad.doc IS NOT NULL OR fee.order_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(f.document->'lines')='array' THEN f.document->'lines' ELSE '[]'::jsonb END) x WHERE x->>'costState'='unknown')
    OR f.document#>>'{costs,shipping,state}'='unknown' OR f.document#>>'{costs,packaging,state}'='unknown')
  ORDER BY (fee.order_id IS NOT NULL OR ad.doc IS NOT NULL) DESC,a.order_date NULLS LAST,a.id LIMIT 100
 LOOP
  candidate:=coalesce(o.ad_document,o.fee_document,o.prior);
  BEGIN
   ev:=public.command63_financial_evidence(o.id);
   IF ev->>'orderBasisHash'=o.bas THEN candidate:=marketplace116a.autonomy_cost_document(candidate,ev);END IF;
  EXCEPTION WHEN OTHERS THEN
   -- Preserve the narrow proven fee plan even when optional cost evidence is unavailable.
   candidate:=coalesce(o.ad_document,o.fee_document,o.prior);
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
 applied integer:=0; deferred integer:=0; examined integer:=0; request_id uuid; stopped boolean:=false; basis_after text; saved public.orders%rowtype;
 reversal jsonb; refunded int:=0; credited bigint:=0; review_count int:=0;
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
 -- Serialize source-identity claims with manual edits. Keep bounded lock timeout.
 lock table public.order_financial_records in share row exclusive mode;
 if exists(select from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation' and a.data->>'job'=p_job::text)
 then raise exception 'Reconciliation job already committed' using errcode='PT409';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 for item in select * from marketplace116a.autonomy_finance_document_plan(clock_timestamp()) loop
  if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
  examined:=examined+1;
  begin
   perform 1 from public.orders where id=item.order_id for share;
   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   select * into current_item from marketplace116a.autonomy_finance_document_plan(clock_timestamp(),item.order_id) p where p.order_id=item.order_id;
   if not found or current_item.revision<>item.revision or current_item.basis<>item.basis or current_item.document is distinct from item.document then deferred:=deferred+1;continue;end if;
   request_id:=md5('autonomy-fee:'||p_job::text||':'||item.order_id::text)::uuid;
   receipt:=public.command63_financial_save(item.order_id,item.revision,item.basis,request_id,item.document);
   perform marketplace116a.autonomy_verify_save(item.order_id,item.revision,request_id,item.basis,item.document,receipt);
   if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation expired' using errcode='P7102';end if;
   applied:=applied+1;
  exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' then
   deferred:=deferred+1;
  when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
   deferred:=deferred+1;stopped:=true;exit;
  end;
 end loop;
 -- Only a fully supported first refund can advance automatic accounting.
 -- No payout, physical return, inventory, dispatch or customer email action.
 if not stopped then
  for item in
   select a.id, l.ref, f.revision, f.document, f.order_basis_hash, a.total_pence
   from public.orders a join public.order_financial_records f on f.order_id=a.id
   join marketplace116.link l on l.order_id=a.id and l.ref=a.external_reference and l.env='production' and l.subject=seller
   where a.sales_channel='EBAY' and a.currency='GBP' and a.payment_status='paid' and a.refunded_pence=0
    and a.status='completed' and f.order_basis_hash=public.command63_finance_basis(a)
    and not exists(select from marketplace116a.order_archive x where x.order_id=a.id)
    and not exists(select from watchtower_b.test_orders t where t.order_id=a.id)
    and not exists(select from marketplace116a.privacy_events e where a.id=any(e.matched_orders))
    and exists(select from marketplace116a.buyer_links b where b.order_id=a.id)
    and not exists(select from marketplace116.financial_evidence e where e.subject=l.subject and e.env=l.env
     and e.source->>'ref'=l.ref and (e.attribution_state='conflict' or e.source->>'kind'='CREDIT'
      or (marketplace116.d4_is_ad(e.source) and e.source->>'direction'='CREDIT')))
    and exists(select from marketplace116.financial_evidence e where e.subject=l.subject and e.env=l.env
     and e.source->>'ref'=l.ref and e.source->>'kind'='REFUND' and e.observed_at between clock_timestamp()-interval '20 minutes' and clock_timestamp())
   order by a.id limit 10 for update of a,f
  loop
   if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
   reversal:=marketplace116a.autonomy_refund_plan(clock_timestamp(),seller,item.ref,item.total_pence,item.document);
   if reversal is null then review_count:=review_count+1;continue;end if;
   examined:=examined+1;
   begin
    update public.orders set refunded_pence=(reversal->>'amount')::bigint,
     latest_refund_at=(reversal->>'at')::timestamptz,
     payment_status=case when total_pence=(reversal->>'amount')::bigint then 'refunded' else 'partially_refunded' end,
     updated_at=clock_timestamp()
    where id=item.id and payment_status='paid' and refunded_pence=0 and public.command63_finance_basis(orders)=item.order_basis_hash
     and paid_at is not null and paid_at<=(reversal->>'at')::timestamptz returning * into saved;
    if not found then raise exception 'Refund basis changed' using errcode='P7102'; end if;
    basis_after:=public.command63_finance_basis(saved);
    request_id:=md5('autonomy-refund:'||item.id::text||':'||(reversal->>'transaction'))::uuid;
    receipt:=public.command63_financial_save(item.id,item.revision,basis_after,request_id,reversal->'document');
    perform marketplace116a.autonomy_verify_save(item.id,item.revision,request_id,basis_after,reversal->'document',receipt);
    if j.lease_until<=clock_timestamp() then raise exception 'Lease expired' using errcode='P7102';end if;
    insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-refund-reconciled',
     jsonb_build_object('job',p_job,'orderId',item.id,'requestId',request_id,'revision',item.revision+1,
      'refundMinor',reversal->'amount','feeCreditMinor',reversal->'credit'));
    applied:=applied+1;refunded:=refunded+1;credited:=credited+(reversal->>'credit')::bigint;
   exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' then
    deferred:=deferred+1;
   when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
    deferred:=deferred+1;stopped:=true;exit;
   end;
  end loop;
 end if;
 if stopped then perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-finance-reconciliation',jsonb_build_object('job',p_job,'examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped));
 return jsonb_build_object('examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped);
end $function$;
