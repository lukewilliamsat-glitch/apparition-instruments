-- Bounded planner only, called under the existing leased finance routine.
-- The accepted fee planner remains authoritative and separate; all new work is additive.
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_finance_document_plan(p_clock timestamptz,p_order uuid DEFAULT NULL)
RETURNS TABLE(order_id uuid, revision bigint, basis text, document jsonb)
LANGUAGE plpgsql STABLE SET search_path TO ''
AS $function$
DECLARE o record; ev jsonb; candidate jsonb; count_out int:=0;
BEGIN
 IF EXISTS(SELECT 1 FROM marketplace116a.privacy_events p WHERE p.outcome IS NULL OR p.outcome='pending_review') THEN RETURN; END IF;
 FOR o IN
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,fee.document AS fee_document
  FROM public.orders a JOIN public.order_financial_records f ON f.order_id=a.id
  JOIN marketplace116.link l ON l.order_id=a.id AND l.env='production' AND l.ref=a.external_reference
  JOIN marketplace116.connection c ON c.env=l.env AND c.subject=l.subject AND c.expires_at>p_clock
  LEFT JOIN marketplace116a.autonomy_fee_plan(p_clock) fee ON fee.order_id=a.id AND fee.revision=f.revision AND fee.basis=f.order_basis_hash
  WHERE (p_order IS NULL OR a.id=p_order) AND a.sales_channel='EBAY' AND a.currency='GBP' AND a.payment_status='paid' AND coalesce(a.refunded_pence,0)=0
   AND f.document->>'currency'='GBP' AND f.order_basis_hash=public.command63_finance_basis(a)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.order_archive x WHERE x.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM watchtower_b.test_orders t WHERE t.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.privacy_events p WHERE a.id=ANY(p.matched_orders))
   AND EXISTS(SELECT 1 FROM marketplace116a.buyer_links b WHERE b.order_id=a.id)
   AND (fee.order_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(f.document->'lines')='array' THEN f.document->'lines' ELSE '[]'::jsonb END) x WHERE x->>'costState'='unknown')
    OR f.document#>>'{costs,shipping,state}'='unknown' OR f.document#>>'{costs,packaging,state}'='unknown')
  ORDER BY (fee.order_id IS NOT NULL) DESC,a.order_date NULLS LAST,a.id LIMIT 100
 LOOP
  candidate:=coalesce(o.fee_document,o.prior);
  BEGIN
   ev:=public.command63_financial_evidence(o.id);
   IF ev->>'orderBasisHash'=o.bas THEN candidate:=marketplace116a.autonomy_cost_document(candidate,ev);END IF;
  EXCEPTION WHEN OTHERS THEN
   -- Preserve the narrow proven fee plan even when optional cost evidence is unavailable.
   candidate:=coalesce(o.fee_document,o.prior);
  END;
  IF candidate IS DISTINCT FROM o.prior THEN
   order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;RETURN NEXT;count_out:=count_out+1;
   IF count_out>=10 THEN RETURN;END IF;
  END IF;
 END LOOP;
END $function$;
REVOKE ALL ON FUNCTION marketplace116a.autonomy_finance_document_plan(timestamptz,uuid) FROM PUBLIC,anon,authenticated,service_role;
