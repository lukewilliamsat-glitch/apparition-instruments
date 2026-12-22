CREATE OR REPLACE FUNCTION marketplace116a.autonomy_ad_document(p_clock timestamp with time zone, seller text, ref text, prior jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
end $function$
;
