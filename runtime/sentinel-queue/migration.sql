set local lock_timeout='2s';
set local statement_timeout='15s';
-- One authorised historical correction. The fingerprint pins the exact order,
-- eBay reference, seller, order basis and previous document without publishing IDs.
create function marketplace116a.sentinel_discount(p_clock timestamptz,p_order uuid)
returns table(order_id uuid,revision bigint,basis text,document jsonb)
language sql stable set search_path='' set jit=off set join_collapse_limit=4 as $discount$
with target as materialized (
 select o.id,o.external_reference ref,o.order_date,o.reference,c.subject,f.revision,f.order_basis_hash,f.document,
  i.seen_at,i.detail,k.authorizer
 from public.orders o
 join public.order_financial_records f on f.order_id=o.id and f.order_basis_hash=public.command63_finance_basis(o)
 join marketplace116.connection c on c.env='production' and c.expires_at>p_clock
 join marketplace116a.issues i on i.env=c.env and i.subject=c.subject and i.issue_key='manual-sync:'||o.id
  and i.ref=o.external_reference and i.kind='local-order' and i.closed_at is null
  and i.detail='The eBay discount differs from a protected local discount. Review the pricing basis.'
 join marketplace116a.capabilities k on k.operation='Financial reconciliation'
 join public.admin_members a on a.user_id=k.authorizer
 where (p_order is null or p_order=o.id) and o.sales_channel='EBAY' and o.currency='GBP' and f.revision=2
  and o.payment_status='paid' and o.status='completed' and o.refunded_pence=0 and o.latest_refund_at is null
  and o.total_pence=718 and o.subtotal_pence=718 and o.delivery_pence=0 and jsonb_array_length(o.items)=1
  and o.items->0 @> '{"productId":"cde-022","quantity":2,"unitPrice":359,"lineTotal":718}'
  and f.document @> '{"currency":"GBP","paymentBreakdownBasis":"seller_net","actualPaidMinor":799,"postageMinor":0,
   "adjustments":[],"discount":{"kind":"percent","minor":0,"percentage":"20"}}'
  and f.document->'adjustments'='[]' and jsonb_array_length(f.document->'lines')=1
  and f.document#>'{lines,0}' @> '{"productId":"cde-022","quantity":2,"unitPriceMinor":359,"priceBasis":"net","discountMinor":0}'
  and encode(sha256(convert_to(jsonb_build_array(o.id,o.external_reference,c.subject,f.order_basis_hash,f.document)::text,'UTF8')),'hex')
    ='f70e7a00093bf020ea3ac942b08d47f6bd44c08ab28de4dea44d6f11b0f02dff'
  and marketplace116a.privacy_scope_ready() and marketplace116a.privacy_order_clear(o.id)
  and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
  and not exists(select from marketplace116a.order_archive h where h.order_id=o.id)
  and not exists(select from public.orders d where d.id<>o.id and d.sales_channel='EBAY' and d.external_reference=o.external_reference)
  and not exists(select from marketplace116.link l where l.env=c.env and (l.order_id=o.id or l.ref=o.external_reference))
  and exists(select from public.order_financial_revisions r join public.order_financial_requests q
   on r.request_id=q.request_id and r.actor_id=q.actor_id and q.order_id=r.order_id
   where r.order_id=o.id and r.revision=f.revision and r.after_document=f.document and r.order_basis_hash=f.order_basis_hash
   and q.result->>'outcome'='committed' and q.result->'document'=f.document and q.result->>'orderBasisHash'=f.order_basis_hash
   and q.result->>'revision'=f.revision::text and q.result->>'requestId'=r.request_id::text and q.result->>'orderId'=o.id::text)
), verified as materialized (
 select x.*,m.run_id from target x
 join lateral (
  select t.*,w.actor,w.finished_at done,w.started_at,w.finance_next,w.finance_gaps,w.finance_from
  from marketplace116a.manual_sync_orders t join marketplace116a.manual_sync_runs w on w.id=t.run_id
  where t.order_id=x.id and w.subject=x.subject and t.finished_at is not null
  order by t.finished_at desc,t.run_id desc limit 1
 ) m on m.external_ref=x.ref and m.finished_at=x.seen_at and m.provider->>'ref'=x.ref
 where m.actor=x.authorizer and m.done<=p_clock and m.started_at>=p_clock-interval '7 days'
  and m.finance_next>=m.started_at and cardinality(m.finance_gaps)=0 and m.finance_from<=x.order_date::timestamp at time zone 'Europe/London'
  and m.order_date=x.order_date and m.reference=x.reference and m.outcome->'issues'=jsonb_build_array(x.detail)
  and coalesce(m.outcome->>'failure','false')='false'
  and m.provider @> '{"payment":"PAID","cancellation":"NONE_REQUESTED","fulfilment":"FULFILLED",
   "hasAdditionalTax":false,"marketplaceTax":null,"buyerTotal":718,"subtotal":798,"customerPostage":0,"discount":80}'
  and m.provider->'refunds'='[]' and jsonb_array_length(m.provider->'lines')=1
  and m.provider#>'{lines,0}' @> '{"quantity":2,"discounted":718,"mappingIssue":null,"mappedSku":"AI-CAP-CDE-225P-223J-200V-S01"}'
)
select x.id,x.revision,x.order_basis_hash,
 x.document||'{"paymentBreakdownBasis":"customer_gross","actualPaidMinor":718,"discount":{"kind":"included","minor":80,"percentage":""}}'::jsonb
from verified x
where (select count(*) from marketplace116a.manual_sync_evidence m where m.run_id=x.run_id and m.provider_ref=x.ref)=3
 and (select count(*)=3 and count(*) filter(where e.source->>'kind'='SALE')=1
  and count(*) filter(where e.source->>'kind'='SHIPPING_LABEL')=1
  and count(*) filter(where e.source->>'kind'='NON_SALE_CHARGE')=1
  and bool_and((e.attribution_state in ('legacy','verified') and e.transaction_id=e.source->>'id'
   and e.source->>'status'='PAYOUT' and m.evidence->>'id'=e.transaction_id
   and m.evidence->>'ref'=x.ref and m.evidence->'amount'=e.source->'amount'
   and m.evidence->'direction'=e.source->'direction' and m.evidence->'kind'=e.source->'kind'
   and coalesce(m.evidence->>'d4Conflict','false')='false'
   and ((e.transaction_id=x.ref and e.source @> '{"kind":"SALE","direction":"CREDIT","amount":134}')
    or e.source @> '{"kind":"SHIPPING_LABEL","direction":"DEBIT","amount":91}'
    or (e.source @> '{"kind":"NON_SALE_CHARGE","direction":"DEBIT","amount":43}' and marketplace116.d4_is_ad(e.source)
     and x.document#>>'{fees,1,chargeReference}'='ebay116:advertising:'||e.transaction_id))) is true)
  from marketplace116.financial_evidence e
  left join marketplace116a.manual_sync_evidence m on m.run_id=x.run_id and m.tx_id=e.transaction_id and m.provider_ref=x.ref
  where e.env='production' and e.subject=x.subject and e.source->>'ref'=x.ref)
$discount$;
revoke all on function marketplace116a.sentinel_discount(timestamptz,uuid) from public,anon,authenticated,service_role;

-- Only evaluate local-order notifications for the exact connected seller.
-- A missing proof returns a NULL reason, including for previously auto-closed rows.
create function marketplace116a.sentinel_plan(p_seller text)
returns table(issue_key text,ref text,seen_at timestamptz,detail text,reason text)
language sql stable set search_path='' set jit=off set join_collapse_limit=4 as $plan$
with candidates as materialized (
 select i.issue_key,i.ref,i.seen_at,i.detail,i.subject,o.id,o.reference,o.order_date,o.status,o.payment_status,
  o.total_pence,o.subtotal_pence,o.delivery_pence,o.refunded_pence,o.items,o.currency,
  public.command63_finance_basis(o) as basis,
  i.issue_key='manual-sync:'||o.id as manual,
  exists(select from marketplace116a.order_archive a where a.order_id=o.id) as archived,
  not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
   and not exists(select from public.orders d where d.id<>o.id and d.sales_channel='EBAY' and d.external_reference=i.ref) as unique_order
 from marketplace116a.issues i
 join marketplace116.connection c on c.env=i.env and c.subject=i.subject and c.expires_at>now()
 left join public.orders o on o.sales_channel='EBAY' and o.external_reference=i.ref
  and i.issue_key in ('manual-sync:'||o.id,'local:'||o.id)
 where i.env='production' and i.subject=p_seller and i.kind='local-order'
 and (i.closed_at is null or (i.closed_by is null and i.resolution like 'SENTINEL / %'))
 and (i.issue_key like 'manual-sync:%' or i.issue_key like 'local:%')
), observations as materialized (
 select x.*,m.run_id,m.provider as p,m.outcome->'issues' as flags,
  (m.finished_at=x.seen_at and m.external_ref=x.ref and m.reference=x.reference and m.order_date=x.order_date
   and m.run_end is not null and coalesce(m.outcome->>'failure','false')='false'
   and x.detail=left(m.outcome#>>'{issues,0}',240)) as same_sync,
  (m.finance_next>=m.started_at and m.finance_from<=x.order_date::timestamp at time zone 'Europe/London'
   and cardinality(m.finance_gaps)=0) as complete,
  f.document as doc,f.revision,f.order_basis_hash
 from candidates x
 left join lateral (
  select t.*,r.started_at,r.finished_at run_end,r.finance_next,r.finance_from,r.finance_gaps
  from marketplace116a.manual_sync_orders t join marketplace116a.manual_sync_runs r on r.id=t.run_id
  where r.subject=x.subject and t.order_id=x.id and t.finished_at is not null
  order by t.finished_at desc,t.run_id desc limit 1
 ) m on true
 left join public.order_financial_records f on f.order_id=x.id
), missing as (
 select x.issue_key,x.id,x.ref from observations x where x.manual and x.same_sync
 and x.flags=jsonb_build_array('eBay returned no exact match. Check the reference in Seller Hub.')
 and x.p->>'issue'=x.detail and not (x.p?'ref')
), eligible as materialized (
 select x.* from observations x
 where x.manual and x.same_sync and x.complete and x.unique_order and not x.archived
 and x.ref~'^[0-9]{2}-[0-9]{5}-[0-9]{5}$' and x.p->>'ref'=x.ref
 and x.currency='GBP' and x.doc->>'currency'='GBP' and x.status='completed'
 and x.doc->>'paymentBreakdownBasis'='customer_gross'
 and x.p @> '{"cancellation":"NONE_REQUESTED","fulfilment":"FULFILLED","hasAdditionalTax":false,"trackingUnavailable":false}'
 and coalesce(x.p->>'marketplaceTax','0')='0' and coalesce(x.doc->>'marketplaceTaxMinor','0')='0'
 and x.doc->'actualPaidMinor'=to_jsonb(x.total_pence) and x.p->'buyerTotal'=to_jsonb(x.total_pence)
 and x.doc->'postageMinor'=to_jsonb(x.delivery_pence) and x.p->'customerPostage'=to_jsonb(x.delivery_pence)
 and x.total_pence=x.subtotal_pence+x.delivery_pence and x.total_pence>0
 and x.doc#>>'{discount,kind}'='included' and x.doc#>>'{discount,minor}'=coalesce(x.p->>'discount','0')
 and x.p->'subtotal'=to_jsonb(x.subtotal_pence+case when x.p->>'discount' is null then 0 when x.p->>'discount'~'^[0-9]{1,13}$' then (x.p->>'discount')::numeric end)
 and x.p->'lines'->1 is null and x.items->1 is null
 and x.p#>'{lines,0,quantity}'=x.items#>'{0,quantity}' and x.p#>'{lines,0,discounted}'=to_jsonb(x.subtotal_pence)
 and x.items#>'{0,lineTotal}'=to_jsonb(x.subtotal_pence) and x.p#>'{lines,0,mappingIssue}'='null'::jsonb
 and x.order_basis_hash=x.basis and marketplace116a.privacy_order_clear(x.id)
 and not exists(select from marketplace116.link l where l.env='production' and (l.order_id=x.id or (l.subject=x.subject and l.ref=x.ref))
  and (l.order_id,l.subject,l.ref) is distinct from (x.id,x.subject,x.ref))
 and exists(select from public.order_financial_revisions r join public.order_financial_requests q
  on q.actor_id=r.actor_id and q.request_id=r.request_id and q.order_id=r.order_id
  where r.order_id=x.id and r.revision=x.revision and r.after_document=x.doc and r.order_basis_hash=x.basis
  and q.result->>'outcome'='committed' and q.result->'document'=x.doc and q.result->>'orderId'=x.id::text
  and q.result->>'orderBasisHash'=x.basis and q.result->>'revision'=x.revision::text and q.result->>'requestId'=r.request_id::text)
), evidence as materialized (
 -- Compare both sources in both directions. Extra charges, missing rows and
 -- contradictory attribution invalidate proof even if the visible fee is zero.
 select x.id, count(*) n,count(*) filter(where e.source->>'kind'='SALE') sales,
  count(*) filter(where e.source->>'kind'='REFUND') refunds,
  count(*) filter(where marketplace116.d4_is_ad(e.source)) ads,
  bool_and((e.transaction_id=e.source->>'id' and e.attribution_state in ('legacy','verified')
   and e.source->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED')
   and m.tx_id=e.transaction_id and m.provider_ref=x.ref and m.evidence->>'ref'=x.ref
   and m.evidence->>'id'=e.transaction_id and m.evidence->'amount'=e.source->'amount'
   and m.evidence->'direction'=e.source->'direction' and m.evidence->'kind'=e.source->'kind'
   and coalesce(m.evidence->>'d4Conflict','false')='false'
   and marketplace116.d4_is_ad(e.source)=marketplace116.d4_is_ad(m.evidence)
   and case e.source->>'kind'
    when 'SALE' then e.source->>'direction'='CREDIT' and e.transaction_id=x.ref and not marketplace116.d4_is_ad(e.source)
    when 'SHIPPING_LABEL' then e.source->>'direction'='DEBIT' and not marketplace116.d4_is_ad(e.source)
    when 'REFUND' then e.source->>'direction'='DEBIT' and not marketplace116.d4_is_ad(e.source)
    when 'NON_SALE_CHARGE' then e.source->>'direction'='DEBIT' and marketplace116.d4_is_ad(e.source)
    else false end) is true) as consistent,
  max(case when e.source->>'amount'~'^[0-9]{1,13}$' then (e.source->>'amount')::bigint end) filter(where e.source->>'kind'='SALE') sale_fee,
  max(e.transaction_id) filter(where e.source->>'kind'='REFUND') refund_tx,
  max(case when e.source->>'amount'~'^[0-9]{1,13}$' then (e.source->>'amount')::bigint end) filter(where e.source->>'kind'='REFUND') debit,
  max(case when m.evidence->>'feeCreditMinor'~'^[0-9]{1,13}$' then (m.evidence->>'feeCreditMinor')::bigint end) filter(where e.source->>'kind'='REFUND') credit
 from eligible x join marketplace116.financial_evidence e on e.env='production' and e.subject=x.subject and e.source->>'ref'=x.ref
 left join marketplace116a.manual_sync_evidence m on m.run_id=x.run_id and m.tx_id=e.transaction_id
 group by x.id
), proven as (
 select x.issue_key,
  case
   when x.payment_status='paid' and x.refunded_pence=0 and x.p->>'payment'='PAID' and x.p->'refunds'='[]'
    and e.refunds=0 and x.doc->'adjustments'='[]' then
    case when x.flags='["The eBay discount differs from a protected local discount. Review the pricing basis."]'::jsonb
      and x.p->>'discount' is not null then 'included discount'
     when x.flags='["Advertising evidence unavailable"]'::jsonb and z.valid and
      x.doc->'fees' @> jsonb_build_array(jsonb_build_object('category','marketplace','state','confirmed','actualMinor',e.sale_fee::bigint))
     then 'confirmed organic sale' end
   when x.payment_status='refunded' and x.refunded_pence=x.total_pence and x.p->>'payment'='FULLY_REFUNDED'
    and x.p->'refunds'='[{"id":"","minor":null,"status":"UNKNOWN"}]'::jsonb
    and x.flags <@ '["eBay payment or refund status differs from the recorded order. Review payment evidence.","Advertising evidence unavailable","Refund evidence needs review against the original payment and local refund record."]'::jsonb
    and e.refunds=1 and z.valid and e.debit::bigint>0 and e.credit::bigint>=0
    and e.debit::bigint+e.credit::bigint=x.total_pence and e.sale_fee::bigint>=e.credit::bigint
    and x.doc->'fees' @> jsonb_build_array(jsonb_build_object('category','marketplace','state','confirmed',
     'actualMinor',e.sale_fee::bigint-e.credit::bigint,'source','Signed eBay Finances evidence · '||x.ref||','||e.refund_tx))
    and x.doc->'adjustments'=jsonb_build_array(jsonb_build_object('id','ebay116-full-'||e.refund_tx,'kind','refund',
      'state','confirmed','minor',x.total_pence,'source','eBay full order refund · signed transaction '||e.refund_tx))
    and exists(select from marketplace116.link l where l.env='production' and l.subject=x.subject and l.order_id=x.id and l.ref=x.ref)
    and exists(select from marketplace116.activity a join public.order_financial_revisions r on r.order_id=x.id
     and r.actor_id=a.actor and r.request_id::text=a.data->>'requestId' and r.revision::text=a.data->>'revision'
     where a.env='production' and a.action='autonomy-refund-reconciled' and a.data->>'orderId'=x.id::text
      and a.data->>'refundMinor'=x.total_pence::text and r.after_document->'adjustments'=x.doc->'adjustments')
   then 'full refund reconciled' end as why
 from eligible x join evidence e on e.id=x.id
 cross join lateral (select e.ads=0 and x.doc->'feesComplete'='true' and jsonb_array_length(x.doc->'fees')=2
  and exists(select from marketplace116a.vanguard_promotion v where v.subject=x.subject and v.ref=x.ref
    and v.organic and v.order_day=x.order_date and v.origin='owner-report')
  and x.doc->'fees' @> jsonb_build_array(jsonb_build_object('id','vanguard-organic-zero','category','advertising',
    'direction','charge','state','confirmed','method','fixed','actualMinor',0,
    'source','Admin verified zero fee against: eBay orders and transaction exports 2026-12-01 / '||x.ref)) as valid) z
 where e.sales=1 and e.sale_fee is not null and e.consistent and e.n=(select count(*) from marketplace116a.manual_sync_evidence m where m.run_id=x.run_id and m.provider_ref=x.ref)
)
select x.issue_key,x.ref,x.seen_at,x.detail,
 case when x.unique_order and x.archived and
  ((x.manual and m.issue_key is not null) or (not x.manual and x.detail='eBay returned no record for this order reference.'))
  then 'archived unmatched order'
 when x.unique_order and not x.manual and x.detail='eBay returned no record for this order reference.' and m.issue_key is not null
  then 'duplicate missing reference'
 else v.why end as reason
from observations x left join missing m on m.id=x.id and m.ref=x.ref
left join proven v on v.issue_key=x.issue_key
$plan$;
revoke all on function marketplace116a.sentinel_plan(text) from public,anon,authenticated,service_role;

-- Preserve the original observation, sync history and any operator disposition.
-- Only SENTINEL's own system closures have this prefix AND no human closer.
create function marketplace116a.sentinel_refresh(p_actor uuid,p_seller text,p_trigger text,p_run uuid)
returns void language plpgsql set search_path='' as $refresh$
begin
 if p_seller is null or not exists(select from public.admin_members a where a.user_id=p_actor)
  or not exists(select from marketplace116.connection c where c.env='production' and c.subject=p_seller and c.expires_at>clock_timestamp())
  or not marketplace116a.privacy_scope_ready() then return;end if;
 if p_trigger='finance' then
  if not exists(select from marketplace116a.jobs j join marketplace116a.capabilities c on c.operation=j.operation
    join marketplace116.automation a on a.operation=j.operation
    where j.id=p_run and j.operation='Financial reconciliation' and j.status='succeeded' and j.code='OK'
    and j.lease_until>clock_timestamp() and c.authorizer=p_actor and a.enabled
    and exists(select from marketplace116.activity e where e.actor=p_actor and e.env='production'
     and e.action='autonomy-finance-reconciliation' and e.data->>'job'=j.id::text
     and e.data->>'stopped'='false' and e.data->>'deferred'='0' and e.data->>'examined'=e.data->>'applied')) then return;end if;
 elsif p_trigger='sync' then
  if not exists(select from marketplace116a.manual_sync_runs r where r.id=p_run and r.subject=p_seller
    and r.actor=p_actor and r.finished_at is not null) then return;end if;
 else return;
 end if;
 -- Another writer can win the row. Leave contended observations for the next scan.
 with decisions as materialized (
  select i.issue_key,i.resolution prior,p.reason from marketplace116a.sentinel_plan(p_seller) p
  join marketplace116a.issues i on i.env='production' and i.subject=p_seller and i.issue_key=p.issue_key
    and i.seen_at=p.seen_at and i.ref is not distinct from p.ref and i.detail=p.detail
  where (p.reason is not null and (i.closed_at is null or (i.closed_by is null and i.resolution like 'SENTINEL / %'
      and i.resolution<>('SENTINEL / '||p.reason))))
   or (p.reason is null and i.closed_at is not null and i.closed_by is null and i.resolution like 'SENTINEL / %')
  order by i.issue_key limit 100 for update of i skip locked
 ), changed as (
  update marketplace116a.issues i set closed_at=case when d.reason is not null then clock_timestamp() end,
    resolution='SENTINEL / '||d.reason,closed_by=null
  from decisions d where i.env='production' and i.subject=p_seller and i.issue_key=d.issue_key
  returning i.issue_key,i.seen_at,d.prior,d.reason
 )
 insert into marketplace116.activity(actor,env,action,data)
 select p_actor,'production',case when reason is null then 'sentinel-reopened' else 'sentinel-resolved' end,
  jsonb_build_object('key',issue_key,'observed',seen_at,'prior',prior,'reason',reason,'trigger',p_trigger,'run',p_run)
 from changed;
exception when others then
 -- Keep the original job result and warnings on a failed scan. Never swallow
 -- cancellation, which PostgreSQL excludes from OTHERS.
 insert into marketplace116.activity(actor,env,action,data) values(p_actor,'production','sentinel-deferred',
  jsonb_build_object('trigger',p_trigger,'run',p_run,'code',sqlstate));
end
$refresh$;
revoke all on function marketplace116a.sentinel_refresh(uuid,text,text,uuid) from public,anon,authenticated,service_role;

-- Live list/status projections only. Historical sync outcomes stay byte-identical.
create function marketplace116a.sentinel_outcome(p_seller text,p_order uuid,p_seen timestamptz,p_outcome jsonb)
returns jsonb language sql stable set search_path='' as $outcome$
 select case when exists(select from marketplace116a.issues i where i.env='production' and i.subject=p_seller
  and i.issue_key='manual-sync:'||p_order and i.kind='local-order' and i.seen_at=p_seen
  and i.closed_at is not null and i.closed_by is null and i.resolution like 'SENTINEL / %'
  and i.detail=left(p_outcome#>>'{issues,0}',240))
 then p_outcome||jsonb_build_object('issues','[]'::jsonb,'state',
   case when p_outcome->>'state'='updated' then 'updated' else 'current' end)
 else p_outcome end
$outcome$;
revoke all on function marketplace116a.sentinel_outcome(text,uuid,timestamptz,jsonb) from public,anon,authenticated,service_role;

-- Apply as one transaction. Abort on drift in any protected entry point.
set local lock_timeout='2s';
do $guard$
declare src text;
begin
 select pg_get_functiondef('public.marketplace116a_admin'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from 'a234e21c591e2b8d21385f1538606b1d0d5397239078eb6a26b47ded3c532e1f'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116a_admin';end if;
 src:=replace(src,$before$   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck' then null else marketplace116a.issues.closed_at end;$before$,$after$   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    ref=case when excluded.kind='local-order' then excluded.ref else marketplace116a.issues.ref end,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck'
      or (marketplace116a.issues.closed_by is null and marketplace116a.issues.resolution like 'SENTINEL / %')
      or (excluded.kind='local-order' and (marketplace116a.issues.ref,marketplace116a.issues.detail)
          is distinct from (excluded.ref,excluded.detail)) then null else marketplace116a.issues.closed_at end;
  -- Remove obsolete closure metadata only on newly opened rows.
  update marketplace116a.issues set resolution=null,closed_by=null
   where env=p_env and subject=subject_key and closed_at is null and (resolution is not null or closed_by is not null)
   and issue_key in (select x->>'key' from jsonb_array_elements(p_data->'rows') x);$after$);
 src:=replace(src,$before$(select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb)))) and closed_at is null;$before$,$after$(select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb))))
    and (closed_at is null or (closed_by is null and resolution like 'SENTINEL / %'));$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_admin'::regproc),'UTF8')),'hex') is distinct from '35f04e1ce1b3606498cda51ed612c732d70c93c2e011629050461e4c38443845'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116a_admin';end if;
 select pg_get_functiondef('public.marketplace116a_job'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '675e140fa2a6feb90c50de9b2f6d9ad394a4ad98c7cfb612a351fe2578058aa0'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116a_job';end if;
 src:=replace(src,$before$   where operation=j.operation;
  return 'true';$before$,$after$   where operation=j.operation;
  if success and j.operation='Financial reconciliation' then
   perform marketplace116a.sentinel_refresh(c.authorizer,s.subject,'finance',j.id)
    from marketplace116a.capabilities c cross join marketplace116.connection s
    where c.operation=j.operation and s.env='production';
  end if;
  return 'true';$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_job'::regproc),'UTF8')),'hex') is distinct from '68f27eb01466d2347ca2d0d023716b3b98e2388c261f7bce7df6d4977b47999a'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116a_job';end if;
 select pg_get_functiondef('public.marketplace116b_manual_sync'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '9faea334dc8c4403dbf3bef50a1b1090f708c9b715ae8b9e450acbe9b087d008'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116b_manual_sync';end if;
 src:=replace(src,$before$  return jsonb_build_object('stage','done');$before$,$after$  perform marketplace116a.sentinel_refresh(p_actor,seller,'sync',p_run);
  return jsonb_build_object('stage','done');$after$);
 src:=replace(src,$before$t.order_id,t.finished_at,t.outcome from marketplace116a.manual_sync_orders t$before$,$after$t.order_id,t.finished_at,
      marketplace116a.sentinel_outcome(seller,t.order_id,t.finished_at,t.outcome) as outcome from marketplace116a.manual_sync_orders t$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116b_manual_sync'::regproc),'UTF8')),'hex') is distinct from '123888140d5941074121d3d86a798702a9f6f24597e9bf5103f735ec1d5310b9'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116b_manual_sync';end if;
 select pg_get_functiondef('marketplace116a.manual_sync_scope'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '7419c50bfa085d6872304334fd4cfedb4b8952742a8e834df6e7e60221928bf7'
 then raise exception 'SENTINEL baseline mismatch for marketplace116a.manual_sync_scope';end if;
 src:=replace(src,$before$select t.outcome,t.finished_at from marketplace116a.manual_sync_orders t$before$,$after$select marketplace116a.sentinel_outcome(p_subject,t.order_id,t.finished_at,t.outcome) as outcome,t.finished_at
    from marketplace116a.manual_sync_orders t$after$);
 src:=replace(src,$before$  where o.sales_channel='EBAY'
    and (not$before$,$after$  where o.sales_channel='EBAY'
    and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
    and (not$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.manual_sync_scope'::regproc),'UTF8')),'hex') is distinct from '7b2526d580df60e3a8c39656410ab014078a9d241972959c89896fe50393afc3'
 then raise exception 'SENTINEL replacement mismatch for marketplace116a.manual_sync_scope';end if;
 select pg_get_functiondef('marketplace116a.autonomy_finance_document_plan'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from 'f5b3d3bf3834d5708de22112f8ff93756e17f5b2fb384b55629d8d96b1d20fee'
 then raise exception 'SENTINEL baseline mismatch for marketplace116a.autonomy_finance_document_plan';end if;
 src:=replace(src,$before$ FOR o IN SELECT * FROM marketplace116a.vanguard_evidence_plan(p_clock,p_order) LIMIT 1 LOOP$before$,$after$ RETURN QUERY SELECT * FROM marketplace116a.sentinel_discount(p_clock,p_order);
 IF FOUND THEN RETURN;END IF;
 FOR o IN SELECT * FROM marketplace116a.vanguard_evidence_plan(p_clock,p_order) LIMIT 1 LOOP$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan'::regproc),'UTF8')),'hex') is distinct from '3815a18f9275917c593d4c198578bba6acdb7a5d79f146cc72c20cbdd58eb158'
 then raise exception 'SENTINEL replacement mismatch for marketplace116a.autonomy_finance_document_plan';end if;
 select pg_get_functiondef('public.marketplace116a_autonomy_finance'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '26338fd8b6e44cea7df7d3281445852cc6a493068352880643031c9e561397e4'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116a_autonomy_finance';end if;
 src:=replace(src,$before$   perform 1 from public.order_financial_records where order_id=item.order_id for update;$before$,$after$   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   -- Only this transition depends on extra evidence. Contention uses the
   -- existing deferred branch. Re-read the proposal under the same locks.
   if item.document->>'paymentBreakdownBasis'='customer_gross' and exists(
    select from public.order_financial_records f where f.order_id=item.order_id and f.document->>'paymentBreakdownBasis'='seller_net') then
    lock table marketplace116a.manual_sync_orders,marketplace116a.manual_sync_runs,marketplace116a.manual_sync_evidence,marketplace116a.issues in share mode nowait;
   end if;$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance'::regproc),'UTF8')),'hex') is distinct from 'ef6351951fb09d6ad9755ebcc319b605bf290c579f5c8658964a07685a8ec19a'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116a_autonomy_finance';end if;
end $guard$;
