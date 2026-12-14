-- Review-only projection. No DML or new public RPC.
create function marketplace116.d4c_ad_preview(p_order uuid,p_document jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare o public.orders%rowtype; linked marketplace116.link%rowtype; fee jsonb; source text; tx text; ids text[];
 seen text[]:='{}'; e marketplace116.financial_evidence%rowtype; amount bigint; total bigint:=0;
 n int:=0; checked int:=0; reasons text[]:='{}'; detail jsonb:='[]'; reason text; 
begin
 select * into strict o from public.orders where id=p_order;
 select * into linked from marketplace116.link where order_id=p_order and env='production' and ref=o.external_reference;
 for fee in select value from jsonb_array_elements(coalesce(p_document->'fees','[]'::jsonb))
 where (value->>'category'='advertising' or (value->'includes')?'advertising')
   and value->>'source' like 'Signed eBay%' loop
  n:=n+1;source:=fee->>'source';amount:=0;reason:=null;
  if linked.order_id is null then reason:='seller-link-missing';
  elsif source not like 'Signed eBay Finances evidence · %' then reason:='source-identity-missing';
  elsif fee->>'category'<>'advertising' or coalesce(jsonb_array_length(fee->'includes'),0)<>0 or fee->>'state'<>'confirmed'
    or fee->>'direction'<>'charge' or coalesce(fee->>'actualMinor','')!~'^[0-9]{1,12}$' or fee->>'actualMinor'='0'
    then reason:='amount-or-category-unresolved';
  else
   ids:=array(select trim(x) from regexp_split_to_table(substring(source from length('Signed eBay Finances evidence · ')+1),',') x);
   if cardinality(ids) not between 1 and 50 or cardinality(ids)<>(select count(distinct x) from unnest(ids) x) then reason:='duplicate-or-bounded-identity';
   else
    foreach tx in array ids loop
     if tx!~'^[A-Za-z0-9_-]{1,120}$' or tx=any(seen) then reason:='duplicate-or-invalid-identity';exit;end if;
     seen:=array_append(seen,tx);
     select * into e from marketplace116.financial_evidence where env='production' and subject=linked.subject and transaction_id=tx;
     if not found then reason:='source-not-retained';exit;end if;
     if e.attribution_state='conflict' then reason:='source-conflict';exit;end if;
     if e.attribution_state<>'verified' or e.source->>'ref' is distinct from linked.ref then reason:='attribution-unverified';exit;end if;
     if e.source->>'id' is distinct from tx or e.source->>'kind' is distinct from 'NON_SALE_CHARGE'
       or not marketplace116.d4_is_ad(e.source) or e.source->>'type'='Ad fee (billing)'
       or e.source->>'direction' is distinct from 'DEBIT' or coalesce(e.source->>'amount','')!~'^[0-9]{1,12}$'
       then reason:='source-amount-or-direction-unresolved';exit;end if;
     -- Do not certify the same transaction cited by another saved fee/order.
     if exists(select 1 from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'fees') other
      where f.order_id<>p_order and other->>'source' like 'Signed eBay Finances evidence · %'
      and tx=any(array(select trim(z) from regexp_split_to_table(substring(other->>'source' from length('Signed eBay Finances evidence · ')+1),',') z)))
      then reason:='source-reused';exit;end if;
     amount:=amount+(e.source->>'amount')::bigint;
    end loop;
    if reason is null and amount<>(fee->>'actualMinor')::bigint then reason:='saved-amount-mismatch';end if;
   end if;
  end if;
  if reason is null then checked:=checked+1;total:=total+amount;else reasons:=array_append(reasons,reason);end if;
  detail:=detail||jsonb_build_array(jsonb_build_object('feeId',fee->>'id','status',coalesce(reason,'linked-amount'),'linkedMinor',case when reason is null then amount end));
 end loop;
 return jsonb_build_object('status',case when n=0 then 'not-applicable' when checked=n then 'linked-amount' else 'review' end,
 'signedFees',n,'linkedFees',checked,'linkedMinor',case when checked>0 then total end,'completeCoverage',false,'reasons',to_jsonb(reasons),'fees',detail);
end $$;
revoke all on function marketplace116.d4c_ad_preview(uuid,jsonb) from public,anon,authenticated,service_role;
