-- One read-only seven-day reconciliation, starting at the provider as well
-- as the local order. Only aggregate counts leave the database. SALE.amount
-- is the normalised marketplace fee in this ledger, never the buyer's gross.
with
 seller as (select subject from marketplace116.connection where env='production' and expires_at>now()),
 evidence as materialized (
  select e.source->>'ref' ref,e.source->>'kind' kind,e.source->>'direction' direction,
   e.source->>'feeType' fee_type,(e.source->>'at')::timestamptz happened,(e.source->>'amount')::bigint minor
  from marketplace116.financial_evidence e join seller s using(subject) where e.env='production'
 ),
 sales as (
  select ref,count(*) receipts,sum(minor) fee from evidence where kind='SALE' and direction='CREDIT'
   and happened between now()-interval '7 days' and now() group by ref
 ),
 current_orders as materialized (
  select o.*,f.document from public.orders o left join public.order_financial_records f on f.order_id=o.id
  where o.sales_channel='EBAY' and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
   and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 ),
 amounts as (
  select o.id,o.status,o.order_date,o.external_reference ref,s.receipts,s.fee,
   exists(select from evidence t where t.ref=o.external_reference and t.kind='SHIPPING_LABEL' and t.direction='DEBIT') has_label,
   (select sum((x->>'actualMinor')::bigint) from jsonb_array_elements(o.document->'fees')x
      where x->>'category'='marketplace' and x->>'state'='confirmed') recorded,
   (select count(*) from jsonb_array_elements(o.document->'fees')x
      where x->>'category'='advertising' and x->>'state'='confirmed') ads,
   exists(select from marketplace116.link l join seller u using(subject) where l.env='production'
    and l.order_id=o.id and l.ref=o.external_reference) linked
  from sales s full join current_orders o on o.external_reference=s.ref
  where s.receipts is not null or o.order_date>(now() at time zone 'Europe/London')::date-7
 ),
 history as (
  select j.*,lag(started_at) over(partition by operation order by started_at) previous,
  max(coalesce(finished_at,now())) over(order by started_at rows between unbounded preceding and 1 preceding) prior_end
  from marketplace116a.jobs j where j.started_at>=now()-interval '6 hours'
 ),
 cadence as (
  select operation,count(*) filter(where status='succeeded') successes,count(*) filter(where status='retry') retries,
  count(*) filter(where prior_end>started_at) overlapping_jobs,
  round(extract(epoch from max(started_at-previous))) longest_gap_seconds,
  count(*) filter(where status='succeeded' and finished_at>=lease_until) late
  from history group by operation
 ),
 watch as (
  select at,data from marketplace116.activity where env='production' and action='fulfilment-check' order by at desc limit 1
 )
select now() as checked_at,
 (select count(*) from seller) connected_sellers,
 (select jsonb_build_object('sale_references',count(*) filter(where receipts is not null),
   'missing_locally',count(*) filter(where id is null),
   'missing_sale_receipt',count(*) filter(where receipts is null),
   'duplicate_receipts',count(*) filter(where receipts>1),
   'missing_links',count(*) filter(where not linked and id is not null),
   'confirmed_marketplace_fee_matches',count(*) filter(where receipts=1 and fee=recorded),
   'advertising_fee_recorded',count(*) filter(where ads>0),
   'pending_with_label',count(*) filter(where status='pending' and has_label),
   'pending_without_label',count(*) filter(where status='pending' and not has_label)) from amounts) sales_and_fees,
 (select count(*) from current_orders where status='pending' and order_date<(now() at time zone 'Europe/London')::date-7) older_pending,
 (select jsonb_object_agg(operation,to_jsonb(c)-'operation') from cadence c) jobs_six_hours,
 (select jsonb_build_object('last_check',at,'updated',data->'updated','held',data->'held','recent',at between now()-interval '20 minutes' and now()) from watch) inbound,
 (select count(*) from marketplace116a.issues i join seller using(subject) where i.env='production' and kind='fulfilment' and closed_at is null) open_fulfilment_issues,
 (select count(*) from marketplace116a.provider_intent where confirmed_at is null or receipt is null) unconfirmed_intents;
