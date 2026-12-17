-- Candidate only: deploy through the protected backend release process.
-- Authenticated administrator must invoke the one-off correction after reviewing the preview.
-- The private helper selects only the two owner-authorised orders and verified retained evidence.
begin;
create or replace function marketplace116a.resolution_historical_refund_plan()
returns table(id uuid,reference text,revision bigint,order_basis_hash text,tx_id text,refund_id text,amount bigint,occurred timestamptz,new_document jsonb)
language sql stable set search_path='' as $plan$
with target as (
select o.id, o.reference,o.external_reference,o.total_pence,o.paid_at,o.items,o.currency,f.document,f.revision,f.order_basis_hash
from public.orders o join public.order_financial_records f on f.order_id=o.id
where o.reference in ('AI-010033','AI-010042') and o.sales_channel='EBAY' and o.status='completed'
and o.payment_status='paid' and o.refunded_pence=0 and o.paid_at is not null
and o.currency='GBP' and f.order_basis_hash=public.command63_finance_basis(o) and f.document->'adjustments'='[]'::jsonb
and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
), snapshots as (
select distinct on(t.id) t.*,m.run_id,m.provider
from target t join marketplace116a.manual_sync_orders m on m.order_id=t.id and m.external_ref=t.external_reference
join marketplace116a.manual_sync_runs w on w.id=m.run_id
join marketplace116.connection c on c.env='production' and c.subject=w.subject and c.expires_at>clock_timestamp()
where m.finished_at is not null and w.finished_at is not null and w.finance_next>=w.started_at and cardinality(w.finance_gaps)=0
order by t.id,m.finished_at desc
), matched as (
select t.*,r.v refund, e.evidence refund_evidence, s.evidence sale, fee.v fee,
e.tx_id
from snapshots t
cross join lateral jsonb_array_elements(t.provider->'refunds') r(v)
join marketplace116a.manual_sync_evidence e on e.run_id=t.run_id and e.provider_ref=t.external_reference and e.evidence->>'kind'='REFUND'
join marketplace116a.manual_sync_evidence s on s.run_id=t.run_id and s.provider_ref=t.external_reference and s.evidence->>'kind'='SALE'
cross join lateral jsonb_array_elements(t.document->'fees') fee(v)
where t.provider->>'ref'=t.external_reference and t.provider->>'payment'='PARTIALLY_REFUNDED'
and t.provider->>'cancellation'='NONE_REQUESTED' and t.provider->>'buyerTotal'=t.total_pence::text
and (select count(*) from jsonb_array_elements(t.provider->'refunds') z where z->>'status'='REFUNDED')=1 and not exists(select from jsonb_array_elements(t.provider->'refunds') z where z->>'status' is distinct from 'REFUNDED' and not (z->>'status'='UNKNOWN' and coalesce(z->>'id','')='' and z->>'minor' is null)) and r.v->>'status'='REFUNDED'
and r.v->>'id'~'^[A-Za-z0-9_-]{1,100}$' and r.v->>'minor'~'^[1-9][0-9]{0,8}$'
and (r.v->>'minor')::bigint<t.total_pence
and e.evidence->>'amount'=r.v->>'minor' and e.evidence->>'direction'='DEBIT' and e.evidence->>'status'='PAYOUT'
and e.tx_id=e.evidence->>'id' and s.tx_id=s.evidence->>'id'
and e.evidence->>'at'~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T' and (e.evidence->>'at')::timestamptz between t.paid_at and now()
and s.evidence->>'direction'='CREDIT' and s.evidence->>'amount'~'^[0-9]{1,9}$'
and e.evidence->>'feeCreditMinor'~'^[0-9]{1,9}$'
and fee.v->>'category'='marketplace' and fee.v->>'state'='confirmed' and fee.v->>'direction'='charge'
and fee.v->>'source'='Signed eBay Finances evidence · '||s.tx_id||','||e.tx_id
and fee.v->>'actualMinor'=((s.evidence->>'amount')::bigint-(e.evidence->>'feeCreditMinor')::bigint)::text
and not exists(select from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'adjustments') a where a->>'id'='ebay116-'||(r.v->>'id') or a->>'source'='Verified eBay Fulfillment evidence · '||(r.v->>'id'))
), plans as (
select id,reference,revision,order_basis_hash,items,currency,tx_id,refund->>'id' refund_id,(refund->>'minor')::bigint amount,(refund_evidence->>'at')::timestamptz occurred,
jsonb_set(document,'{adjustments}',jsonb_build_array(jsonb_build_object('id','ebay116-'||(refund->>'id'),'kind','refund','minor',(refund->>'minor')::bigint,'state','confirmed','source','Verified eBay Fulfillment evidence · '||(refund->>'id')))) new_document
from matched
)
select id,reference,revision,order_basis_hash,tx_id,refund_id,amount,occurred,new_document from plans;
$plan$;
revoke all on function marketplace116a.resolution_historical_refund_plan() from public,anon,authenticated;
create or replace function public.marketplace116a_resolution_refund(p_order uuid,p_expected_revision bigint,p_confirm boolean default false)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='1s' set statement_timeout='10s' as $apply$
declare
 actor uuid:=public.command63_finance_actor(); p record; saved public.orders%rowtype;
 request_id uuid; basis text; receipt jsonb;
begin
 if p_order is null or p_expected_revision is null or p_expected_revision<1 then raise exception 'Order and exact revision required'; end if;
 if not exists(select from public.orders where id=p_order and reference in ('AI-010033','AI-010042')) then raise exception 'Order not in authorised historical correction'; end if;
 if p_confirm is distinct from true then
  select * into strict p from marketplace116a.resolution_historical_refund_plan() v where v.id=p_order;
  return jsonb_build_object('reference',p.reference,'revision',p.revision,'amountMinor',p.amount,'refundId',p.refund_id,'occurred',p.occurred);
 end if;
 -- Lock source and destination records, keeping scheduled writers and historic evidence separate.
 lock table marketplace116a.manual_sync_runs,marketplace116a.manual_sync_orders,marketplace116a.manual_sync_evidence,marketplace116a.order_archive,watchtower_b.test_orders,marketplace116a.privacy_events in share mode;
 lock table public.order_financial_records in share row exclusive mode;
 perform 1 from public.orders where id=p_order for update;
 if exists(select from marketplace116a.privacy_events where p_order=any(matched_orders)) then raise exception 'Order requires privacy review'; end if;
 select * into strict p from marketplace116a.resolution_historical_refund_plan() v where v.id=p_order;
 if p.revision<>p_expected_revision then raise exception 'Financial revision changed' using errcode='PT409'; end if;
 request_id:=md5('resolution-historical-refund:'||p.id::text||':'||p.tx_id)::uuid;
 if exists(select from public.order_financial_requests r where r.request_id=marketplace116a_resolution_refund.request_id) then raise exception 'Refund request already recorded'; end if;
 update public.orders set refunded_pence=p.amount,latest_refund_at=p.occurred,payment_status='partially_refunded',updated_at=clock_timestamp()
 where id=p.id and payment_status='paid' and refunded_pence=0 and public.command63_finance_basis(orders)=p.order_basis_hash returning * into strict saved;
 basis:=public.command63_finance_basis(saved);
 receipt:=public.command63_financial_save(p.id,p.revision,basis,request_id,p.new_document);
 perform marketplace116a.autonomy_verify_save(p.id,p.revision,request_id,basis,p.new_document,receipt);
 insert into marketplace116.activity(actor,env,action,data)
 values(actor,'production','resolution-historical-refund',jsonb_build_object('orderId',p.id,'requestId',request_id,'revision',p.revision+1,'refundMinor',p.amount,'transaction',p.tx_id));
 return jsonb_build_object('reference',p.reference,'refundMinor',p.amount,'revision',p.revision+1,'requestId',request_id);
end $apply$;
revoke all on function public.marketplace116a_resolution_refund(uuid,bigint,boolean) from public,anon;
grant execute on function public.marketplace116a_resolution_refund(uuid,bigint,boolean) to authenticated;
commit;
