-- Exact prior refund planner for isolated tests.
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_refund_plan(p_clock timestamp with time zone, p_seller text, p_ref text, p_total bigint, prior jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
end $function$
;
