create or replace function marketplace116.d4_stage(p_env text,p_subject text,s jsonb) returns void
language plpgsql set search_path='' as $$
declare tx text:=s->>'id'; prior marketplace116.financial_evidence%rowtype;
 incoming jsonb; proof jsonb; newref text; oldref text; incoming_state text; next_state text;
 verified boolean:=false; inserted_count int; financial_conflict boolean;
begin
 if p_env not in ('production','sandbox') or coalesce(p_subject,'')='' or coalesce(tx,'')='' or length(tx)>120
 or jsonb_typeof(s) is distinct from 'object' then raise exception 'Invalid finance evidence' using errcode='22023';end if;
 -- Do not accept client-supplied raw provider payloads into the audit table.
 incoming:=jsonb_build_object('id',tx,'ref',left(coalesce(s->>'ref',''),80),'kind',left(s->>'kind',40),
 'type',left(s->>'type',80),'feeType',left(s->>'feeType',80),'direction',left(s->>'direction',20),
 'amount',case when jsonb_typeof(s->'amount')='number' then s->'amount' else null end,
 'at',left(s->>'at',40),'status',left(s->>'status',50),'payout',left(s->>'payout',100));
 proof:=s->'d4Proof';
 newref:=nullif(incoming->>'ref','');
 incoming_state:=case when newref is null then 'unknown' else 'legacy' end;
 if proof->>'state'='conflict' then incoming_state:='conflict';
 elsif p_env='production' and proof->>'state' in ('direct','typed-order','typed-line') and newref ~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$'
 and proof->'refs'=jsonb_build_array(newref)
 and incoming->>'kind'='NON_SALE_CHARGE' and incoming->>'type'='Ad fee'
 and incoming->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
 and incoming->>'direction' in ('DEBIT','CREDIT') and (incoming->>'amount') ~ '^[0-9]{1,12}$'
 and exists(select 1 from marketplace116.link l join public.orders o on o.id=l.order_id
 join marketplace116.connection c on c.env=l.env and c.subject=l.subject
 where l.env=p_env and l.subject=p_subject and l.ref=newref and o.external_reference=newref and o.sales_channel='EBAY' and c.expires_at>now())
 then incoming_state:='verified'; verified:=true;end if;
 -- Atomic insert/lock on the existing canonical transaction key.
 insert into marketplace116.financial_evidence(env,subject,transaction_id,source,attribution_state,attributed_at)
 values(p_env,p_subject,tx,case when marketplace116.d4_is_ad(incoming) then incoming else s-'d4Proof' end,
 case when marketplace116.d4_is_ad(incoming) then incoming_state else 'legacy' end,case when verified then now() end)
 on conflict do nothing;
 get diagnostics inserted_count=row_count;
 select * into strict prior from marketplace116.financial_evidence where env=p_env and subject=p_subject and transaction_id=tx for update;
 if not marketplace116.d4_is_ad(prior.source) and not marketplace116.d4_is_ad(incoming) and prior.attribution_state<>'conflict' then
  if inserted_count=0 then update marketplace116.financial_evidence set source=s-'d4Proof',observed_at=now()
   where env=p_env and subject=p_subject and transaction_id=tx;end if;
  return;
 end if;
 -- Record source and bounded proof only, not arbitrary JSON supplied to this function.
 if inserted_count=0 then
  perform marketplace116.d4_observe(p_env,p_subject,tx,jsonb_build_object('source',
   (select jsonb_object_agg(key,value) from jsonb_each(prior.source) where key in ('id','ref','kind','type','feeType','direction','amount','at','status','payout')),
   'state',prior.attribution_state));
 end if;
 perform marketplace116.d4_observe(p_env,p_subject,tx,jsonb_build_object('source',incoming,'state',incoming_state,
  'method',case when proof->>'state' in ('direct','typed-order','typed-line','conflict','line-unverified','absent') then proof->>'state' end));
 if inserted_count=1 then return;end if;
 oldref:=nullif(prior.source->>'ref','');
 financial_conflict:=exists(select 1 from unnest(array['amount','kind','feeType','direction','type']) k
 where prior.source->k is not null and prior.source->k<>'null'::jsonb and prior.source->>k<>''
 and incoming->k is not null and incoming->k<>'null'::jsonb and incoming->>k<>'' and prior.source->k<>incoming->k);
 if prior.attribution_state='conflict' or incoming_state='conflict' or financial_conflict or
 (oldref is not null and newref is not null and oldref<>newref) then
  update marketplace116.financial_evidence set attribution_state='conflict' where env=p_env and subject=p_subject and transaction_id=tx;
 elsif verified then
  update marketplace116.financial_evidence set source=prior.source||jsonb_strip_nulls(incoming),
  attribution_state='verified',attributed_at=now(),observed_at=now() where env=p_env and subject=p_subject and transaction_id=tx;
 -- Sparse/legacy replay must not refresh the freshness timestamp, erase a reference or promote verification.
 end if;
end $$;
revoke all on function marketplace116.d4_stage(text,text,jsonb) from public,anon,authenticated,service_role;

-- Review-only projection. No DML or new public RPC.
create or replace function marketplace116.d4c_ad_preview(p_order uuid,p_document jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare o public.orders%rowtype; linked marketplace116.link%rowtype; fee jsonb; source text; tx text; ids text[];
 seen text[]:='{}'; e marketplace116.financial_evidence%rowtype; amount bigint; total bigint:=0;
 n int:=0; checked int:=0; reasons text[]:='{}'; detail jsonb:='[]'; reason text; credit_count bigint:=0; credit_linked bigint:=0; credit_minor bigint; credit_unresolved bigint:=0; 
begin
 select * into strict o from public.orders where id=p_order;
 select l.* into linked from marketplace116.link l join marketplace116.connection c on c.env=l.env and c.subject=l.subject
 where l.order_id=p_order and l.env='production' and l.ref=o.external_reference and c.expires_at>now();
 -- Credit observations are evidence for review, never a net fee or implied reversal.
 -- Retained canonical rows are unique by transaction identity. Billing rows cannot establish signed credit identity.
 if linked.order_id is not null then
  select count(*),count(*) filter(where evidence.attribution_state='verified' and evidence.source->>'kind'='NON_SALE_CHARGE'
   and evidence.source->>'type'='Ad fee' and evidence.source->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
   and evidence.source->>'id'=evidence.transaction_id and coalesce(evidence.source->>'amount','')~'^[1-9][0-9]{0,11}$'),
   sum(case when evidence.attribution_state='verified' and evidence.source->>'kind'='NON_SALE_CHARGE'
   and evidence.source->>'type'='Ad fee' and evidence.source->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
   and evidence.source->>'id'=evidence.transaction_id and coalesce(evidence.source->>'amount','')~'^[1-9][0-9]{0,11}$' then (evidence.source->>'amount')::bigint end)
   into credit_count,credit_linked,credit_minor
   from marketplace116.financial_evidence evidence where env='production' and subject=linked.subject
    and evidence.source->>'ref'=linked.ref and marketplace116.d4_is_ad(evidence.source) and evidence.source->>'direction'='CREDIT';
  credit_unresolved:=credit_count-credit_linked;
 end if;
 for fee in select value from jsonb_array_elements(coalesce(p_document->'fees','[]'::jsonb))
 where (value->>'category'='advertising' or (value->'includes')?'advertising')
   and value->>'source' like 'Signed eBay%' loop
  n:=n+1;source:=fee->>'source';amount:=0;reason:=null;
  if linked.order_id is null then reason:='seller-link-missing';
  elsif source not like 'Signed eBay Finances evidence · %' then reason:='source-identity-missing';
  elsif fee->>'category' is distinct from 'advertising' or coalesce(jsonb_array_length(fee->'includes'),0)<>0 or fee->>'state' is distinct from 'confirmed'
    or fee->>'direction' is distinct from 'charge' or coalesce(fee->>'actualMinor','')!~'^[0-9]{1,12}$' or fee->>'actualMinor'='0'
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
 if credit_count>0 then reasons:=array_append(reasons,'credit-relationship-and-completeness-unverified');end if;
 return jsonb_build_object('status',case when credit_count>0 then 'review' when n=0 then 'not-applicable' when checked=n then 'linked-amount' else 'review' end,
 'signedFees',n,'linkedFees',checked,'linkedMinor',case when checked>0 then total end,'completeCoverage',false,'reasons',to_jsonb(reasons),'fees',detail,
 'creditEvidence',jsonb_build_object('observations',credit_count,'linkedObservations',credit_linked,'unresolvedObservations',credit_unresolved,'observedCreditMinor',credit_minor,'netFeeMinor',null,'completeCoverage',false));
end $$;
revoke all on function marketplace116.d4c_ad_preview(uuid,jsonb) from public,anon,authenticated,service_role;
