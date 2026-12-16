-- Run via the authorised database connector. Read-only aggregate diagnostics.
-- Do not use an Admin identity or token. This script never opens a lease.
select now() as checked,
(select max(version) from supabase_migrations.schema_migrations) as migration,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by id)) from public.orders t) as orders,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by order_id)) from public.order_financial_records t) as finances,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by order_id,revision)) from public.order_financial_revisions t) as journal,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by component_id)) from public.inventory t) as inventory,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by id)) from ironclad69.movements t) as movements,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by id)) from ironclad69.batches t) as batches,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by id)) from marketplace116a.import_attempts t) as attempts,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by order_id)) from marketplace116.link t) as links,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by order_id,identity_key)) from marketplace116a.buyer_links t) as buyer_keys,
(select md5(string_agg(md5(to_jsonb(t)::text),'' order by operation)) from marketplace116a.capabilities t) as capabilities,
(select md5(string_agg(md5(jsonb_build_array(t.operation,t.enabled,t.minutes,t.revision)::text),'' order by operation)) from marketplace116.automation t) as settings,
(select count(*) from marketplace116a.jobs where status in ('queued','running')) as leases,
(select count(*) from marketplace116.automation where enabled and operation in ('Financial retrieval','Order retrieval') and minutes=60 and failures=0 and last_success>now()-interval '2 hours') as readers,
(select count(*) from marketplace116.automation where not enabled and minutes=5 and operation in ('Order import','Financial reconciliation','Dispatch','Listing stock')) as inactive,
(select count(*) from marketplace116a.capabilities where operation not in ('Order retrieval','Financial retrieval')) as write_grants,
(select count(*) from marketplace116a.privacy_events where outcome is null or outcome='pending_review') as pending,
(select count(*) from marketplace116a.privacy_events where (outcome is null or outcome='pending_review') and (cardinality(matched_orders)>0 or identity_keys && array(select identity_key from marketplace116a.buyer_links))) as matches;

select a.operation,a.enabled,a.minutes,a.failures,a.next_due,a.last_success,
 c.operation is not null as capability, j.status as latest_receipt
from marketplace116.automation a
left join marketplace116a.capabilities c on c.operation=a.operation
left join marketplace116a.jobs j on j.operation=a.operation and j.finished_at=a.last_success
order by a.operation;

select j.operation,count(*) filter(where j.status='succeeded') ok,
 count(*) filter(where j.status='succeeded' and a.actor is not null) logged
from marketplace116a.jobs j left join lateral (
 select actor from marketplace116.activity where env='production'
 and action=case j.operation when 'Order retrieval' then 'order-read' when 'Financial retrieval' then 'finances-read' end
 and at between j.started_at and j.finished_at limit 1
) a on true where j.finished_at>='2026-12-16 10:32:50+00' group by j.operation;

select sales_channel,payment_status,count(*) n,count(distinct o.external_reference) refs,
 count(f.order_id) finance,count(*) filter(where f.order_basis_hash=public.command63_finance_basis(o)) current_basis,
 count(*) filter(where f.document=r.after_document and f.order_basis_hash=r.order_basis_hash) journal_match
from public.orders o left join public.order_financial_records f on f.order_id=o.id
left join public.order_financial_revisions r on r.order_id=f.order_id and r.revision=f.revision
group by 1,2;
select state,stock,count(*) n,count(distinct provider_ref) refs,count(distinct order_id) orders,
 max(finished_at) latest from marketplace116a.import_attempts group by 1,2;

-- Timestamp correlation is supporting evidence. The historical journal
-- does not have a direct order foreign key for upstream movements.
with imported as (select o.* from public.orders o join marketplace116a.import_attempts a on o.id=a.order_id where a.state='imported' and a.stock='deduct'),
expected as (select o.id,o.created_at,p->>'componentId' cp, sum((p->>'quantity')::int*(i->>'quantity')::int) units from imported o
 cross join lateral jsonb_array_elements(items) i
 cross join lateral jsonb_array_elements(case when i->>'type'='component' then jsonb_build_array(jsonb_build_object('componentId',i->>'productId','quantity',1)) else i#>'{snapshot,stockRequirements}' end) p
 group by 1,2,3),
checks as (select x.*,t.component_id is not null tracked,m.delta, (select count(*) from imported o where o.created_at=x.created_at) concurrent,(select min(created_at) from ironclad69.movements mv where mv.component_id=x.cp) since from expected x
 left join ironclad69.tracking t on t.component_id=x.cp
 left join ironclad69.movements m on m.component_id=x.cp and m.created_at=x.created_at and m.kind='upstream') select tracked,case when delta=-units and concurrent=1 then 'exact' when since>created_at then 'before tracking' when since is null then 'untracked' else 'review' end result,count(*) n,count(distinct id) orders,sum(units) units,sum(-delta) moved from checks
 group by 1,2;

select distinct c.target,x->>'onHand' physical,x->>'units' pool,
 x->>'coverage' cost_coverage,x->>'reservationIntegrity' holds
from marketplace116.catalogue c cross join lateral (select ironclad69.nexus_stock(c.target) x) a
order by c.target;

select x->>'costState' as cost_state,count(*) lines,count(*) filter(where x->>'unitCostMicro' is not null) costed
from public.orders o join public.order_financial_records f on f.order_id=o.id
cross join lateral jsonb_array_elements(f.document->'lines') x where o.sales_channel='EBAY' group by 1;

select source->>'kind' kind,source->>'type' typ,source->>'direction' dir,attribution_state,count(*) n,
 count(distinct source->>'ref') refs,sum((source->>'amount')::bigint) minor,count(*) filter(where l.order_id is not null) linked
from marketplace116.financial_evidence e left join marketplace116.link l
 on l.env=e.env and l.subject=e.subject and l.ref=e.source->>'ref'
where e.env='production' group by 1,2,3,4;

with ad as (
 select marketplace116.d4c_ad_preview(o.id,f.document) ev
 from public.orders o join public.order_financial_records f on f.order_id=o.id where sales_channel='EBAY'
)
select ev->>'status' status,ev->'reasons' gaps,count(*) n,sum((ev->>'linkedMinor')::int) linked_minor
from ad group by 1,2;

select count(*) joined,count(*) filter(where (e.source->>'amount')::bigint=(x->>'actualMinor')::bigint
 and x->>'source'='Signed eBay Finances evidence · '||e.transaction_id) exact
from marketplace116.financial_evidence e join marketplace116.link l
 on l.env=e.env and l.subject=e.subject and l.ref=e.source->>'ref'
join public.order_financial_records f using(order_id)
cross join lateral jsonb_array_elements(f.document->'fees') x
where e.env='production' and x->>'category'='marketplace' and e.source->>'kind'='SALE';

with cited as (
 select trim(v.id) id from public.order_financial_records f
 cross join lateral jsonb_array_elements(f.document->'fees') x
 cross join lateral regexp_split_to_table(split_part(x->>'source',' · ',2),',') v(id)
 where x->>'source' like 'Signed eBay Finances evidence · %'
)
select count(*) refs,count(distinct id) distinct_refs,count(*) filter(where id='') missing from cited;

select action,count(*) receipts,max(at) latest
from marketplace116.activity where env='production' and action in
 ('autonomy-order-import','autonomy-finance-reconciliation','autonomy-refund-reconciled','autonomy-safety-stop')
group by 1;

-- Match each writer to the same production retrieval and authoriser evidence used
-- by marketplace116a_activate_local. No signatures, grant or Admin action.
with consent as (
  select max(at) as event_time from marketplace116.activity
  where env='production' and action='seller-consent'
)
select now() checked,w.operation,w.minutes,w.enabled,
  exists(select from marketplace116a.capabilities cap where cap.operation=w.operation) writer_grant,
  exists(select from marketplace116.connection c where c.env='production' and c.expires_at>now()) seller_current,
  exists(
    select from marketplace116a.jobs j
    join marketplace116.automation a on a.operation=j.operation and a.last_success=j.finished_at and a.enabled and a.failures=0
    join marketplace116a.capabilities c on c.operation=j.operation
    join public.admin_members m on m.user_id=c.authorizer cross join consent
    where j.operation=case w.operation when 'Order import' then 'Order retrieval' else 'Financial retrieval' end
    and j.status='succeeded' and j.code='OK' and j.finished_at>=consent.event_time
    and j.finished_at between now()-interval '2 hours' and now() and c.provider_verified_at is not null
  ) fresh_authorized_read,
  (select count(*) from marketplace116a.privacy_events where outcome is null or outcome='pending_review') privacy_pending,
  (select count(*) from marketplace116a.jobs j where j.operation=w.operation) writer_jobs
from marketplace116.automation w
where w.operation in ('Order import','Financial reconciliation') order by w.operation;
