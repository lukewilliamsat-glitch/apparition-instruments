-- Retire stale manual-sync attention rows only when the existing verified commercial proof
-- establishes that the precise historical issue has been resolved. No order/fee/stock writes.
with candidates as materialized (
 select x.env,x.subject,x.issue_key,x.detail,o.id,o.external_reference,o.payment_status,o.refunded_pence,
 f.revision,f.document
 from marketplace116a.issues x join public.orders o
  on x.issue_key='manual-sync:'||o.id::text and (x.ref=o.reference or x.ref=o.external_reference)
 join public.order_financial_records f on f.order_id=o.id
 where x.env='production' and x.closed_at is null and x.kind='local-order'
 and x.detail in ('Linked advertising evidence differs or is missing locally; review before applying.',
 'eBay payment or refund status differs from the recorded order. Review payment evidence.')
 and o.sales_channel='EBAY' and o.status='completed' and o.currency='GBP'
 and f.order_basis_hash=public.command63_finance_basis(o)
 and marketplace116a.privacy_order_clear(o.id)
 and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
 and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 for update of x,o,f
), proven as (
 select x.env,x.subject,x.issue_key,case when x.detail='Linked advertising evidence differs or is missing locally; review before applying.' then
  'NEXUS ETERNITY: existing saved signed advertising and transaction fee pair verified; legacy manual-sync issue resolved.'
 else 'NEXUS ETERNITY: existing historical refund, exact saved revision and durable provider-evidence receipt verified; legacy manual-sync issue resolved.' end as resolution
 from candidates x where
 (x.detail='Linked advertising evidence differs or is missing locally; review before applying.'
  and x.payment_status='paid' and coalesce(x.refunded_pence,0)=0
  and marketplace116.d4c_ad_preview(x.id,x.document)->>'status'='linked-amount'
  and marketplace116a.verified_pair(x.id,x.subject,x.external_reference,x.document)
  and exists(select from marketplace116.link l join marketplace116.connection c on c.env=l.env and c.subject=l.subject
   where l.env=x.env and l.subject=x.subject and l.order_id=x.id and l.ref=x.external_reference and c.expires_at>now()))
 or
 (x.detail='eBay payment or refund status differs from the recorded order. Review payment evidence.'
  and x.payment_status='partially_refunded' and x.refunded_pence>0
  and jsonb_array_length(x.document->'adjustments')=1
  and x.document#>>'{adjustments,0,kind}'='refund'
  and x.document#>>'{adjustments,0,state}'='confirmed'
  and x.document#>>'{adjustments,0,minor}'=x.refunded_pence::text
  and x.document#>>'{adjustments,0,source}' like 'Verified eBay Fulfillment evidence · %'
  and exists(select from marketplace116.activity a
   join public.order_financial_requests r on r.order_id=x.id and r.request_id::text=a.data->>'requestId'
   where a.env=x.env and a.action='resolution-historical-refund' and a.data->>'orderId'=x.id::text
   and a.data->>'revision'=x.revision::text and r.result->>'revision'=x.revision::text
   and a.data->>'refundMinor'=x.refunded_pence::text
   and exists(select from marketplace116a.manual_sync_evidence me join marketplace116a.manual_sync_runs mr on mr.id=me.run_id
    where mr.subject=x.subject and mr.finished_at is not null and me.provider_ref=x.external_reference
    and me.tx_id=a.data->>'transaction' and me.evidence->>'amount'=x.refunded_pence::text
    and me.evidence->>'direction'='DEBIT')))
)
update marketplace116a.issues i set closed_at=clock_timestamp(),closed_by=null,resolution=p.resolution
from proven p where i.env=p.env and i.subject=p.subject and i.issue_key=p.issue_key and i.closed_at is null;
