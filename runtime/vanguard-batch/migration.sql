-- VANGUARD bounded reconciliation follow-up. No record changes on installation.
do $$ begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)'::regprocedure),'UTF8')),'hex') <> '8045f0be3cc4db74e76b2487b746668595c7b1312c9579fe82030a9884f8845e' then raise exception 'Unexpected financial plan baseline';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.vanguard_evidence_plan(timestamptz,uuid)'::regprocedure),'UTF8')),'hex') <> 'ec68b27da0bf5e502c1a1a52048fca5b055faf71e5e9e31da97855d26151c9ab' then raise exception 'Unexpected evidence plan baseline';end if;
end $$;
CREATE OR REPLACE FUNCTION marketplace116a.vanguard_evidence_plan(p_clock timestamp with time zone, p_order uuid DEFAULT NULL::uuid)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, document jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare o record; candidate jsonb; sale jsonb; replacement jsonb; ev jsonb;
begin
 if not marketplace116a.privacy_scope_ready() then return;end if;
 for o in
 select a.id,a.external_reference,a.order_date,f.revision rev,f.order_basis_hash bas,f.document prior,c.subject,
  p.organic,p.origin,p.observed_at,p.order_day,r.before_record,r.after_record
 from public.orders a join public.order_financial_records f on f.order_id=a.id
 join marketplace116.connection c on c.env='production' and c.expires_at>p_clock
 left join marketplace116a.vanguard_promotion p on p.subject=c.subject and p.ref=a.external_reference
 left join marketplace116a.vanguard_history_revision r on r.order_id=a.id
 where (p_order is null or p_order=a.id) and a.sales_channel='EBAY' and a.currency='GBP' and a.payment_status='paid'
 and a.refunded_pence=0 and a.status<>'cancelled' and f.document->>'currency'='GBP'
 and f.order_basis_hash=public.command63_finance_basis(a) and marketplace116a.privacy_order_clear(a.id)
 and not exists(select from marketplace116a.order_archive x where x.order_id=a.id)
 and not exists(select from watchtower_b.test_orders t where t.order_id=a.id)
 and not exists(select from public.orders x where x.id<>a.id and x.sales_channel='EBAY' and x.external_reference=a.external_reference)
 and ((r.after_record is not null and f.document#>>'{costs,packaging,minor}'=r.before_record->>'packaging_minor' and f.document#>>'{costs,packaging,state}'=r.before_record->>'cost_state')
   or (p.ref is not null and ((p.organic and f.document->'feesComplete'='false'::jsonb and jsonb_array_length(f.document->'fees')=1)
      or (exists(select from jsonb_array_elements(f.document->'fees') x where x->>'id'='vanguard-organic-zero' and x->>'actualMinor'='0')
          and exists(select from marketplace116.financial_evidence e where e.env='production' and e.subject=c.subject and e.source->>'ref'=a.external_reference and marketplace116.d4_is_ad(e.source))))))
 order by a.order_date,a.id
 loop
  candidate:=o.prior;
  if o.organic and o.order_day=o.order_date
   and (o.origin='owner-report' or (o.origin='provider' and o.order_day<=p_clock::date-2 and exists(
    select from marketplace116.link l where l.order_id=o.id and l.env='production' and l.subject=o.subject and l.ref=o.external_reference)))
   and not exists(select from marketplace116.financial_evidence e where e.env='production' and e.subject=o.subject
       and e.source->>'ref'=o.external_reference and (e.attribution_state='conflict' or e.source->>'kind' not in ('SALE','SHIPPING_LABEL') or marketplace116.d4_is_ad(e.source)))
   and (select count(*) from marketplace116.financial_evidence e where e.env='production' and e.subject=o.subject
       and e.source->>'ref'=o.external_reference and e.source->>'kind'='SALE')=1
  then
   select e.source into sale from marketplace116.financial_evidence e where e.env='production' and e.subject=o.subject
    and e.source->>'ref'=o.external_reference and e.source->>'kind'='SALE' and e.transaction_id=e.source->>'id'
    and e.attribution_state in ('legacy','verified') and (o.origin='owner-report' or e.source->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED'));
   replacement:=marketplace116a.vanguard_zero_document(candidate,o.external_reference,sale,o.origin);
   if replacement is not null then candidate:=replacement;end if;
  end if;
  -- If later signed evidence contradicts our automated zero, replace it only
  -- through the original narrow signed-debit planner. Otherwise hold for review.
  if exists(select from marketplace116.link l where l.order_id=o.id and l.env='production' and l.subject=o.subject and l.ref=o.external_reference)
   and exists(select from jsonb_array_elements(candidate->'fees') f where f->>'id'='vanguard-organic-zero' and f->>'actualMinor'='0')
  then
   replacement:=marketplace116a.autonomy_ad_document(p_clock,o.subject,o.external_reference,
    jsonb_set(jsonb_set(candidate,'{fees}',(select jsonb_agg(f) from jsonb_array_elements(candidate->'fees') f where f->>'id'<>'vanguard-organic-zero'),false),'{feesComplete}','false',false));
   if replacement is not null then candidate:=replacement;end if;
  end if;
  if o.after_record is not null and candidate#>>'{costs,packaging,minor}'=o.before_record->>'packaging_minor'
     and candidate#>>'{costs,packaging,state}'=o.before_record->>'cost_state'
     and candidate#>>'{costs,packaging,source}'='QUARTERMASTER historical packaging '||o.id
     and candidate#>>'{costs,shipping,minor}'=o.after_record->>'postage_minor'
     and exists(select from quartermaster79.historical_packaging h where h.order_id=o.id and to_jsonb(h)=o.after_record) then
   ev:=public.command63_financial_evidence(o.id);
   if ev->>'orderBasisHash'=o.bas and ev->'fulfilmentIssues'='[]' and ev#>>'{packaging,minor}'=o.after_record->>'packaging_minor'
     and ev#>>'{packaging,state}'=o.after_record->>'cost_state' then candidate:=jsonb_set(candidate,'{costs,packaging}',ev->'packaging',false);end if;
  end if;
  if candidate is distinct from o.prior then
   order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;return next;
   -- The SRF materialises its rows. Stop inside the function, not at its caller.
   if p_order is null then return;end if;
  end if;
 end loop;
end $function$
;
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_finance_document_plan(p_clock timestamp with time zone, p_order uuid DEFAULT NULL::uuid)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, document jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE o record; ev jsonb; candidate jsonb; count_out int:=0; vanguard_ids uuid[]:='{}';
BEGIN
 IF NOT marketplace116a.privacy_scope_ready() THEN RETURN; END IF;
 FOR o IN SELECT * FROM marketplace116a.vanguard_evidence_plan(p_clock,p_order) LIMIT 1 LOOP
  order_id:=o.order_id;revision:=o.revision;basis:=o.basis;document:=o.document;
  vanguard_ids:=array_append(vanguard_ids,order_id);RETURN NEXT;count_out:=count_out+1;
  IF count_out>=1 THEN RETURN;END IF;
 END LOOP;
 FOR o IN
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,fee.document AS fee_document, ad.doc AS ad_document
  FROM public.orders a JOIN public.order_financial_records f ON f.order_id=a.id
  JOIN marketplace116.link l ON l.order_id=a.id AND l.env='production' AND l.ref=a.external_reference
  JOIN marketplace116.connection c ON c.env=l.env AND c.subject=l.subject AND c.expires_at>p_clock
  LEFT JOIN marketplace116a.autonomy_fee_plan(p_clock) fee ON fee.order_id=a.id AND fee.revision=f.revision AND fee.basis=f.order_basis_hash
  LEFT JOIN LATERAL (select marketplace116a.autonomy_ad_document(p_clock,c.subject,l.ref,
      coalesce(fee.document,f.document)) as doc offset 0) ad on true
  WHERE (p_order IS NULL OR a.id=p_order) AND NOT(a.id=any(vanguard_ids)) AND a.sales_channel='EBAY' AND a.currency='GBP' AND a.payment_status='paid' AND coalesce(a.refunded_pence,0)=0
   AND f.document->>'currency'='GBP' AND f.order_basis_hash=public.command63_finance_basis(a)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.order_archive x WHERE x.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM watchtower_b.test_orders t WHERE t.order_id=a.id)
   AND marketplace116a.privacy_order_clear(a.id)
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
   IF count_out>=2 THEN RETURN;END IF;
  END IF;
 END LOOP;
END $function$
;
