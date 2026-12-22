-- HORIZON label follow-up. Apply atomically. No settings or commercial row changes.
set local lock_timeout='2s';
set local statement_timeout='15s';
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_order_clear(uuid)'::regprocedure),'UTF8')),'hex') is distinct from 'f84336c4bbbed0543e866bc868920314a5d312312bcf2c3d89d8cc89a009b2e1'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_order_clear(uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)'::regprocedure),'UTF8')),'hex') is distinct from 'b334109c77f808d6b71d75f0298586fa5e98130346ccaa3e2d1565f21a295574'
 then raise exception 'HORIZON definition mismatch for marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('quartermaster79.nexus_fulfilment(public.orders)'::regprocedure),'UTF8')),'hex') is distinct from 'a2744ff239354ea1876340d95dde886f5ed35c6becf07c52da0b0c5d78a1b1e3'
 then raise exception 'HORIZON definition mismatch for quartermaster79.nexus_fulfilment(public.orders)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') is distinct from '715e4bda96f0b97a7e3a519ce910182b6769bf40c415d87ec3f15f144c599645'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_autonomy_finance(uuid)';end if;
end $guard$;
do $guard$ begin
 if to_regprocedure('marketplace116a.horizon_label_cost(timestamptz,uuid,text,text,jsonb)') is not null
  or to_regclass('marketplace116a.horizon_privacy_blocker') is null
  or to_regclass('marketplace116.horizon_financial_ref') is null
  or to_regclass('marketplace116.horizon_finance_job') is null
 then raise exception 'HORIZON base required without label extension';end if;
end $guard$;
CREATE OR REPLACE FUNCTION marketplace116a.horizon_label_cost(p_clock timestamp with time zone, p_order uuid, p_seller text, p_ref text, prior jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare label marketplace116.financial_evidence%rowtype; qm jsonb;
begin
 -- Called only inside the guarded, revalidated document plan. No label purchase.
 if prior#>'{costs,shipping}' is distinct from '{"state":"unknown","minor":null,"source":""}'::jsonb
   or prior->>'currency' is distinct from 'GBP' then return prior;end if;
 begin
  select e.* into strict label from marketplace116.financial_evidence e
   where e.env='production' and e.subject=p_seller and e.source->>'ref'=p_ref
     and (e.source->>'kind'='SHIPPING_LABEL' or e.source->>'type'='Postage');
 exception when no_data_found or too_many_rows then return prior;end;
 -- The existing signed normaliser supplies numeric pence only for GBP.
 if (label.source->>'type'='Postage' and label.source->>'kind'='SHIPPING_LABEL'
  and label.source->>'id'=label.transaction_id and label.transaction_id~'^[A-Za-z0-9_-]{1,120}$'
  and label.source->>'direction'='DEBIT' and label.source->>'feeType'=''
  and label.source->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED')
  and label.attribution_state in ('legacy','verified')
  and label.observed_at between p_clock-interval '20 minutes' and p_clock
  and jsonb_typeof(label.source->'amount')='number' and label.source->>'amount'~'^[1-9][0-9]{0,8}$'
  and not marketplace116a.autonomy_claimed(label.transaction_id)) is not true then return prior;end if;
 if exists(select from marketplace116.financial_evidence x where x.env='production' and x.subject=p_seller and x.source->>'ref'=p_ref
   and (x.attribution_state='conflict' or coalesce(x.source->>'kind','') not in ('SALE','SHIPPING_LABEL','NON_SALE_CHARGE')
    or (x.source->>'kind'='NON_SALE_CHARGE' and (x.source->>'direction' is distinct from 'DEBIT' or not marketplace116.d4_is_ad(x.source)))))
  or exists(select from public.orders other where other.sales_channel='EBAY' and other.external_reference=p_ref and other.id<>p_order)
  or exists(select from public.order_financial_records f
   where f.document#>>'{costs,shipping,source}' like 'Signed eBay Finances evidence · %' and
    label.transaction_id=any(array(select btrim(t) from regexp_split_to_table(split_part(f.document#>>'{costs,shipping,source}',' · ',2),',') t)))
 then return prior;end if;
 select quartermaster79.nexus_fulfilment(o) into qm from public.orders o
  where o.id=p_order and o.external_reference=p_ref and o.status in ('dispatched','completed')
   and o.payment_status='paid' and o.refunded_pence=0 and o.sales_channel='EBAY' and o.currency='GBP'
   and exists(select from marketplace116.link l where l.order_id=o.id and l.env='production' and l.subject=p_seller and l.ref=p_ref);
 if qm->>'orderId' is distinct from p_order::text or qm->'issues' is distinct from '[]'::jsonb
    or qm->'shipping' is distinct from 'null'::jsonb then return prior;end if;
 return jsonb_set(prior,'{costs,shipping}',jsonb_build_object('minor',label.source->'amount','state','confirmed',
    'source','Signed eBay Finances evidence · '||label.transaction_id),false);
end $function$
;
revoke all on function marketplace116a.horizon_label_cost(timestamptz,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION marketplace116a.privacy_order_clear(p_order uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET enable_seqscan TO 'off'
AS $function$
 select marketplace116a.privacy_keys_clear(array(select b.identity_key from marketplace116a.buyer_links b where b.order_id=p_order))
 and not exists(select from marketplace116a.privacy_events e where e.matched_orders @> array[p_order])
$function$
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
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,c.subject AS seller,l.ref AS seller_ref,fee.document AS fee_document, ad.doc AS ad_document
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
  candidate:=marketplace116a.horizon_label_cost(p_clock,o.id,o.seller,o.seller_ref,candidate);
  BEGIN
   ev:=public.command63_financial_evidence(o.id);
   IF ev->>'orderBasisHash'=o.bas THEN candidate:=marketplace116a.autonomy_cost_document(candidate,ev);END IF;
  EXCEPTION WHEN OTHERS THEN
   -- The subtransaction leaves the independent fee and signed label proposal intact.
   null;
  END;
  IF candidate IS DISTINCT FROM o.prior THEN
   order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;RETURN NEXT;count_out:=count_out+1;
   IF count_out>=2 THEN RETURN;END IF;
  END IF;
 END LOOP;
END $function$
;
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_order_clear(uuid)'::regprocedure),'UTF8')),'hex') is distinct from 'd2b7597a71a70fcbf8f796c8ea90acfc320c4ff1109c11db8ed448017e26bd56'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_order_clear(uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)'::regprocedure),'UTF8')),'hex') is distinct from 'f5b3d3bf3834d5708de22112f8ff93756e17f5b2fb384b55629d8d96b1d20fee'
 then raise exception 'HORIZON definition mismatch for marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.horizon_label_cost(timestamptz,uuid,text,text,jsonb)'::regprocedure),'UTF8')),'hex') is distinct from 'a13f377c5b8bfd9eaddaf35af63b3fa58e820156fb0baee983d4ad433b169f29'
 then raise exception 'HORIZON definition mismatch for marketplace116a.horizon_label_cost(timestamptz,uuid,text,text,jsonb)';end if;
end $guard$;
