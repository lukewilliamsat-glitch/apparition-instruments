-- A single read-only snapshot. Run as an operator in a READ ONLY transaction.
-- No buyer, order, transaction, listing or seller identifiers are returned.
-- Observations are the last provider receipt, never a fresh eBay call.
with
 live as materialized (
  select o.id,o.sales_channel,o.payment_status,o.refunded_pence,o.total_pence,o.external_reference,o.fulfillment_applied_at,
   f.revision,f.document,f.order_basis_hash=public.command63_finance_basis(o) basis_ok
  from public.orders o left join public.order_financial_records f on f.order_id=o.id
  where not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
   and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
 ),
 ebay as materialized (select * from live where sales_channel='EBAY'),
 imports as materialized (
  select a.*,e.revision,e.fulfillment_applied_at,e.document
  from marketplace116a.import_attempts a join marketplace116.connection s on s.env='production' and s.subject=a.subject
  left join ebay e on e.id=a.order_id and e.external_reference=a.provider_ref
 ),
 snap as materialized (
  select a.order_id,c, a.document->'lines'->((c->>'line_index')::int) line
  from imports a join ironclad69.order_average_cost s using(order_id)
  cross join lateral jsonb_array_elements(s.costs)c
  where a.state='imported' and a.created_at>=timestamptz '2026-12-18 00:00Z'
 ),
 fees as materialized (
  select lower(nullif(btrim(x->>'chargeReference'),'')) ref from public.order_financial_records f
  cross join lateral jsonb_array_elements(f.document->'fees')x
 ),
 evidence as materialized (
  select e.*,o.id from marketplace116.financial_evidence e join marketplace116.connection s using(env,subject)
   left join ebay o on o.external_reference=e.source->>'ref'
  where e.env='production'
 ),
 refunds as materialized (
  select o.id,o.refunded_pence,
   (select sum((x->>'minor')::bigint) from jsonb_array_elements(o.document->'adjustments')x where x->>'kind'='refund') ledger,
   (select sum((e.source->>'amount')::bigint) from evidence e where e.id=o.id and e.source->>'kind'='REFUND' and e.source->>'direction'='DEBIT') provider
  from ebay o where o.refunded_pence>0
 ),
 plans as materialized (select * from marketplace116a.autonomy_finance_document_plan(now())),
 pools as materialized (
  select c.id,c.active,i.quantity,t.component_id is not null tracked,ironclad69.nexus_stock(c.id) p
  from public.components c left join public.inventory i on i.component_id=c.id left join ironclad69.tracking t on t.component_id=c.id
 ),
 offers as (
  select c.listing||':'||c.sku key,c.target,c.units,(p.p->>'available')::integer/nullif(c.units,0) expected
  from marketplace116.catalogue c left join pools p on p.id=c.target
 ),
 last_check as materialized (
  select at,data from marketplace116.activity where env='production' and action='nexus-outbound'
   and data->>'operation'='Listing stock' order by at desc limit 1
 ),
 readings as (
  select r->>'key' key,(r->>'available')::integer qty,(r->>'expected')::integer target
  from last_check cross join lateral jsonb_array_elements(data->'readings')r
 ),
 packs as (
  select s.*,m.balance,p.remaining from quartermaster86.stock s
  left join (select sku,sum(quantity_delta) balance from quartermaster79.movement group by sku) m using(sku)
  left join (select sku,sum(remaining) remaining from quartermaster79.purchase group by sku)p using(sku)
 )
select now() as checked_at,
 (select jsonb_object_agg(operation,jsonb_build_object('enabled',enabled,'interval',minutes,'failures',failures,
   'last_success',last_success,'next_due',next_due,'error',last_error)) from marketplace116.automation) automation,
 (select jsonb_build_object('active',count(*) filter(where status in ('queued','running')),
   'expired_unstarted',count(*) filter(where code='Lease expired' and started_at is null),
   'expired_started',count(*) filter(where code='Lease expired' and started_at is not null),
   'duplicate_slots',count(*)-count(distinct (operation,due_at))) from marketplace116a.jobs where due_at>=now()-interval '24 hours' or status in ('queued','running')) jobs_24h,
 (select jsonb_build_object('schedule',c.schedule,'ticks',count(r.runid),'failed',count(*) filter(where r.status='failed'))
   from cron.job c left join cron.job_run_details r on c.jobid=r.jobid and r.start_time>=now()-interval '24 hours'
   where c.jobname='marketplace116a-due' and c.active group by c.schedule) scheduler,
 (select jsonb_build_object('orders',count(*),'financial_documents',count(revision),'stale_basis',count(*) filter(where basis_ok is not true),
   'payment_differences',count(*) filter(where (document->>'actualPaidMinor')::bigint is distinct from total_pence),
   'incomplete_fees',count(*) filter(where document->>'feesComplete' is distinct from 'true'),
   'unknown_packaging',count(*) filter(where document#>>'{costs,packaging,state}'='unknown'),
   'duplicate_references',count(external_reference)-count(distinct external_reference))
  from ebay) active_ebay,
 (select jsonb_build_object('attempts',count(*),'imported',count(*) filter(where state='imported'),
   'unresolved',count(*) filter(where state not in ('imported','failed')),
   'missing_active_order_or_document',count(*) filter(where state='imported' and revision is null),
   'duplicate_imports',count(*) filter(where state='imported')-count(distinct provider_ref) filter(where state='imported'),
   'recent_orders',count(*) filter(where state='imported' and created_at>=timestamptz '2026-12-18 00:00Z'),
   'recent_allocations',count(fulfillment_applied_at) filter(where state='imported' and created_at>=timestamptz '2026-12-18 00:00Z'),
   'recent_cost_snapshots',(select count(distinct order_id) from snap),
   'recent_single_line_cost_differences',(select count(*) from snap where (select count(*) from snap x where x.order_id=snap.order_id)=1
     and (line is null or (line->>'quantity'=c->>'quantity' and (line->>'unitCostMicro')::numeric is distinct from (c->>'unit_micro')::numeric))))
  from imports) intake,
 (select jsonb_build_object('duplicate_nonempty_fee_refs',count(ref)-count(distinct ref),'plans',(select count(*) from plans),
   'refunds',(select count(*) from refunds),'refund_mismatches',(select count(*) from refunds where ledger is distinct from refunded_pence or provider is distinct from refunded_pence),
   'evidence_conflicts',(select count(*) from evidence where attribution_state='conflict'),
   'verified_ad_debits',(select count(*) from evidence where id is not null and attribution_state='verified' and source->>'direction'='DEBIT' and marketplace116.d4_is_ad(source)),
   'unclaimed_verified_ad_debits',(select count(*) from evidence where id is not null and attribution_state='verified' and source->>'direction'='DEBIT' and marketplace116.d4_is_ad(source) and not marketplace116a.autonomy_claimed(transaction_id))) from fees) finance,
 (select jsonb_build_object('tracked',count(*) filter(where tracked),'unbalanced',count(*) filter(where tracked and ((p->>'balanceDelta')::bigint is distinct from 0 or quantity<0)),
   'reservations_for_review',count(*) filter(where p->>'reservationIntegrity' is distinct from 'consistent'),
   'partial',count(*) filter(where tracked and p->>'coverage'='partial'),
   'unpriced_units',sum(quantity-(p->>'costedUnits')::bigint) filter(where tracked),
   'active_untracked_units',sum(quantity) filter(where active and not tracked),
   'invalid_lots',(select count(*) from ironclad69.batches where remaining not between 0 and quantity),
   'movements',(select count(*) from ironclad69.movements),
   'bad_movements',(select count(*) from ironclad69.movements where previous+delta is distinct from resulting or resulting<0)) from pools) inventory,
 (select jsonb_build_object('observed_at',(select at from last_check),'offers',(select count(*) from offers),'observations',(select count(*) from readings),
   'pools',count(distinct o.target),'matched',count(*) filter(where o.expected>=0 and r.qty=o.expected and r.target=o.expected),
   'unmatched',count(*) filter(where (o.expected>=0 and r.qty=o.expected and r.target=o.expected) is not true),
   'duplicate_observations',(select count(*)-count(distinct key) from readings),
   'active_overrides',(select count(*) from marketplace116.mapping where env='production' and active))
   from offers o full join readings r using(key)) last_listing_check,
 (select jsonb_build_object('intents',count(*),'missing_confirmations',count(*) filter(where confirmed_at is null or receipt is null or confirmed_at<attempted_at),
   'dispatch_receipts',count(confirmed_at) filter(where operation='Dispatch'),
   'dispatch_candidates',(select count(*) from marketplace116a.autonomy_dispatch_readiness(now())),
   'awaiting_packing',(select count(*) from quartermaster86.eligible_orders where stage='awaiting'),
   'pack_variances',(select count(*) from packs where available<0 or reserved<0 or quantity<>available+reserved or quantity<>coalesce(balance,0) or quantity<>coalesce(remaining,0))) from marketplace116a.provider_intent) fulfilment,
 (select jsonb_build_object('open_issues',(select count(*) from marketplace116a.issues where env='production' and closed_at is null),
   'privacy_ready',marketplace116a.privacy_scope_ready(),'pending',count(*),'pending_matches',count(*) filter(where cardinality(matched_orders)>0))
   from marketplace116a.privacy_events where outcome is null or outcome='pending_review') as exceptions;
