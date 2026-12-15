-- Production wave 2, shared read contracts and private evidence storage.
-- Exact target acdxpxvksvdwfajntzfx must be verified outside SQL.
-- No external provider activation, data backfill, historical stock or financial edits.
set local lock_timeout='2s';
set local statement_timeout='35s';
set local search_path=public,pg_catalog;
do $gate$
begin
 if current_database()<>'postgres' or (select count(*) from supabase_migrations.schema_migrations)<>94 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '40f05e3a913e3886c2b85abc14bc8b8c' then raise exception 'Production ledger drift';end if;
 if md5(pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure)) is distinct from '5dce6280947d2ae8710695349c80adfb' then raise exception 'Definition drift: eclipse_finance.nexus_b1_row(public.orders)';end if;
 if md5(pg_get_functiondef('public.ironclad69_weighted(text[])'::regprocedure)) is distinct from '9df61d954663b0f37c2ec384cc796fa9' then raise exception 'Definition drift: public.ironclad69_weighted(text[])';end if;
 if md5(pg_get_functiondef('public.command63_financial_evidence(uuid)'::regprocedure)) is distinct from '5b55b1686e27bb59effdd2161063961d' then raise exception 'Definition drift: public.command63_financial_evidence(uuid)';end if;
 if md5(pg_get_functiondef('public.marketplace116a_admin(uuid,text,text,jsonb)'::regprocedure)) is distinct from '2b130aea27b752eba9762f400e566976' then raise exception 'Definition drift: public.marketplace116a_admin(uuid,text,text,jsonb)';end if;
 if to_regclass('marketplace116.d4_observations') is not null or to_regprocedure('ironclad69.nexus_stock(text)') is not null or to_regprocedure('quartermaster79.nexus_fulfilment(public.orders)') is not null then raise exception 'Existing convergence objects';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.inventory,ironclad69.batches,marketplace116.financial_evidence in share mode;
create temporary table nexus_wave2_before on commit drop as select
 (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders_hash,
 (select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance_hash,
 (select md5(string_agg(to_jsonb(i)::text,',' order by component_id)) from public.inventory i) inventory_hash,
 (select md5(string_agg(to_jsonb(b)::text,',' order by id)) from ironclad69.batches b) batches_hash,
 (select md5(string_agg((to_jsonb(e))::text,',' order by env,subject,transaction_id)) from marketplace116.financial_evidence e) evidence_hash;
-- runtime/nexus-ascension/d4b/storage.sql df40f9df380be27385821a2d34a62f8ea945bda9
-- Isolated candidate. Production install requires separately protected approval and exact baseline.
alter table marketplace116.financial_evidence add column attribution_state text not null default 'legacy'
 check(attribution_state in ('legacy','unknown','verified','conflict'));
alter table marketplace116.financial_evidence add column attributed_at timestamptz;
create table marketplace116.d4_observations(
 env text not null,subject text not null,transaction_id text not null,
 digest bytea not null,observation jsonb not null,observed_at timestamptz not null default now(),
 primary key(env,subject,transaction_id,digest));
alter table marketplace116.d4_observations enable row level security;
revoke all on marketplace116.d4_observations from public,anon,authenticated,service_role;
create function marketplace116.d4_is_ad(s jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(s->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE') or s->>'type' in ('Ad fee','Ad fee (billing)'),false)
$$;
revoke all on function marketplace116.d4_is_ad(jsonb) from public,anon,authenticated,service_role;

create function marketplace116.d4_observe(p_env text,p_subject text,p_id text,s jsonb) returns void
language sql set search_path='' as $$
 insert into marketplace116.d4_observations(env,subject,transaction_id,digest,observation)
 values(p_env,p_subject,p_id,sha256(convert_to(s::text,'UTF8')),s)
 on conflict do nothing
$$;
revoke all on function marketplace116.d4_observe(text,text,text,jsonb) from public,anon,authenticated,service_role;

create function marketplace116.d4_stage(p_env text,p_subject text,s jsonb) returns void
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
 and incoming->>'kind'='NON_SALE_CHARGE' and marketplace116.d4_is_ad(incoming)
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
 financial_conflict:=exists(select 1 from unnest(array['amount','kind','feeType','direction']) k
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

-- runtime/nexus-ascension/d4c/preview.sql d68ea5746bdbd7bf33070fe288363b053bca05c7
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

-- runtime/nexus-ascension/finality-credits/candidate.sql d2f194238525abca0002d32513b25d798141878f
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

-- runtime/nexus-ascension/d4c/b1-overlay.sql 4a3c0155f861263c2924e537ed595514b2581df1
create or replace function eclipse_finance.nexus_b1_row(o public.orders) returns jsonb
language plpgsql stable set search_path='' as $$
declare
 f public.order_financial_records%rowtype;
 basis text:=public.command63_finance_basis(o);
 classified boolean:=exists(select from watchtower_b.test_orders where order_id=o.id);
 archived boolean:=exists(select from marketplace116a.order_archive where order_id=o.id);
 result jsonb; doc jsonb; calc jsonb; problems text[]:='{}'; idx int:=0;
 item jsonb; ln jsonb; exact jsonb; frozen jsonb; estimates jsonb; pick jsonb;
 micro numeric; quantity int; pid text; sku text; provenance text; confirmed boolean;
 material boolean; aggregate_trace boolean; material_minor numeric;
 material_total numeric; required_fee text; fee_gaps text[]:='{}'; restricted boolean; traces jsonb:='[]'; a jsonb; key text;
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';
begin
 select * into f from public.order_financial_records where order_id=o.id;
 result:=jsonb_build_object('orderId',o.id,'reference',o.reference,'currency',o.currency,'channel',o.sales_channel,
 'policyVersion','nexus-b1.1','orderBasisHash',basis,'savedFinanceRevision',coalesce(f.revision,0),
 'savedBasis',f.order_basis_hash,'savedDocument',f.document,'classifiedTest',classified,'archived',archived,
 'payment',o.payment_status,'total',o.total_pence,'refund',o.refunded_pence,'items',(select jsonb_agg(jsonb_build_object('sku',v->'sku','quantity',v->'quantity','lineTotal',v->'lineTotal',
 'productId',coalesce(v->>'productId',v#>>'{snapshot,componentId}',v#>>'{snapshot,assemblyId}')) order by n)
 from jsonb_array_elements(o.items) with ordinality as t(v,n)));
 if o.payment_status is null or o.payment_status not in ('paid','partially_refunded','refunded') or
 (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null)) then
  return (result-'savedDocument'-'items')||'{"kind":"notApplicable","reason":"No verified payment"}'::jsonb;
 end if;
 if o.currency is distinct from 'GBP' or (f.order_id is not null and f.order_basis_hash is distinct from basis) or (classified and (o.sales_channel not in ('DIRECT','WEBSITE')
   or exists(select from marketplace116.link where order_id=o.id) or exists(select from marketplace116a.buyer_links where order_id=o.id))) then
  return result||'{"kind":"review","reason":"Currency, classification or saved basis requires reconciliation"}'::jsonb;
 end if;
 doc:=f.document;
 if doc is null then
  select jsonb_build_object('policyVersion','marketplace-contribution-v2','currency','GBP',
   'lines',jsonb_agg(jsonb_build_object('id','line-'||(i-1),'label',left(x->>'name',500),
    'productId',coalesce(x->>'productId',x#>>'{snapshot,componentId}',x#>>'{snapshot,assemblyId}',''),
    'quantity',x->'quantity','unitPriceMinor',x->'unitPrice','priceBasis','net',
    'discountMinor',case when o.sales_channel='WEBSITE' and (x#>>'{snapshot,pricing,unitDiscount}')::numeric=
    (x#>>'{snapshot,pricing,originalUnitPrice}')::numeric-(x->>'unitPrice')::numeric then
     (x#>>'{snapshot,pricing,unitDiscount}')::numeric*(x->>'quantity')::int else 0 end,
    'unitCostMicro',null,'costState','unknown','costSource','') order by i),
   'discount',jsonb_build_object('kind','none','minor',0,'percentage',''),'postageMinor',o.delivery_pence,
   'actualPaidMinor',o.total_pence,'paymentBreakdownBasis','customer_gross',
   'marketplaceTaxMinor',case when o.sales_channel='WEBSITE' then 0 end,
   'marketplaceTaxState',case when o.sales_channel='WEBSITE' then 'confirmed' else 'unknown' end,
   'marketplaceTaxSource','Website channel only has no marketplace pass-through',
   'fees','[]'::jsonb,'feesComplete',false,'costs',jsonb_build_object('shipping',blank,'packaging',blank,'other',blank,'labour',jsonb_build_object('state','excluded')),
   'tax',jsonb_build_object('state','unreviewed','minor',null,'source',''),
   'adjustments',case when o.refunded_pence>0 then jsonb_build_array(jsonb_build_object('id','recorded-refund','kind','refund',
    'minor',o.refunded_pence,'state','confirmed','source','Recorded order refund')) else '[]'::jsonb end)
  into doc from jsonb_array_elements(o.items) with ordinality t(x,i);
 end if;
 -- Strict service reads. Errors propagate to the unavailable state.
 exact:=public.ironclad69_cost_read(o.id);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId'],false) or item ?| array['exactUnitIds','matchedSetId'];
  confirmed:=false;micro:=null;provenance:=null;
  select jsonb_agg(r) into a from jsonb_array_elements(exact) r where (r->>'line_index')::int=idx;
  pick:=a->0;
  if jsonb_array_length(a)>1 or (pick is not null and ((pick->>'component_id') is distinct from pid or
   (pick->>'quantity')::int is distinct from quantity or coalesce(pick->>'basis','') not in ('allocated_batch','verified_physical_trace'))) then
    problems:=array_append(problems,'Ambiguous allocation '||idx);
  elsif pick is not null then
   micro:=round(coalesce((pick->>'line_cost_minor')::numeric*10000/quantity,
    (pick->>'batch_total_minor')::numeric*10000/(pick->>'batch_quantity')::numeric));
   confirmed:=pick->>'basis'='verified_physical_trace';
   provenance:=pick->>'basis';
   if micro is null then problems:=array_append(problems,'Incomplete allocation '||idx);end if;
  elsif not restricted and ln->>'costState'='unknown' then
   select r into pick from jsonb_array_elements(frozen) r where (r->>'line_index')::int=idx;
   if pick is null and item->>'type'='component' and item->>'currency'='GBP'
    and item#>>'{snapshot,sku}'=sku and item#>>'{snapshot,componentId}'=pid and item#>'{snapshot,stockRequirements}' is null
    and (sku ~ '^AI-[A-Z0-9-]+-S01$' or (pid=sku and pid in ('bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600'))
     or ('{"AI-TB-CLASSIC-1NF":"bleed-cap","AI-TB-DUNCAN-1NF-150K":"bleed-duncan","AI-TB-PREMIUM-225P-1NF-150K":"bleed-premium","AI-TB-PRS-180PF":"bleed-prs"}'::jsonb->>sku)=pid) then
    estimates:=coalesce(estimates,ironclad69.average_order_lines(o.items,null,true));
    select r into pick from jsonb_array_elements(estimates) r where (r->>'line_index')::int=idx;
    provenance:='current weighted estimate';
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  material:=exists(select from ironclad69.opening_evidence e join ironclad69.batches b on b.id=e.batch_id
   where (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id'));
  if ln->>'costState'='unknown' and micro is not null then
   confirmed:=confirmed and not material;
   if material then provenance:='Opening basis unverified, possibly material only';end if;
   ln:=ln||jsonb_build_object('unitCostMicro',micro,'costState',case when confirmed then 'confirmed' else 'estimated' end,
    'costSource','IRONCLAD '||provenance,'costProvenance',jsonb_build_object('basis',case when confirmed then 'historical_snapshot' else 'current_estimate' end));
  elsif confirmed and micro is distinct from (ln->>'unitCostMicro')::numeric then
   problems:=array_append(problems,'Saved cost differs from exact allocation '||idx);
  end if;
  material_minor:=null;
  if concat_ws(' ',ln->>'costSource',ln#>>'{costProvenance,notes}') ~* 'material[ -]only|raw[ -]materials?' then
   material_minor:=round((ln->>'unitCostMicro')::numeric*quantity/10000);
   if material_minor is not null then material_total:=coalesce(material_total,0)+material_minor;end if;
   provenance:='Material only; full landed acquisition unknown';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Material only; full landed acquisition unknown','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
 foreach key in array array['packaging','shipping'] loop
  src:=costs->key; a:=doc->'costs'->key;
  if src->>'state' in ('confirmed','estimated') then
   if a->>'state'='unknown' and not(key='packaging' and doc?'fulfilmentSnapshot') then doc:=jsonb_set(doc,array['costs',key],src);
   elsif a->'minor' is distinct from src->'minor' then problems:=array_append(problems,'Saved '||key||' differs from QUARTERMASTER');end if;
  end if;
 end loop;
 -- Every supported channel requires a transaction charge or documented
 -- zero. DIRECT accepts a payment fee or an evidenced marketplace selling fee.
 foreach required_fee in array (case when o.sales_channel='EBAY'
   then array['marketplace','advertising'] else array['payment'] end) loop
  if not exists (
   select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge' and fee->>'state' in ('confirmed','estimated')
     and (fee->>'category'=required_fee or (fee->'includes') ? required_fee
      or (o.sales_channel='DIRECT' and required_fee='payment' and fee->>'category'='marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor') is not null
      or (fee->>'method'='percentage' and nullif(fee->>'percentage','') is not null))
  ) then
   fee_gaps:=array_append(fee_gaps,'Missing '||required_fee||' charge coverage');
  end if;
 end loop;
 -- D4C preserves the saved financial document, but withholds full contribution
 -- where provider-attributed advertising evidence has not been reconciled.
 if o.sales_channel='EBAY' then
  a:=marketplace116.d4c_ad_preview(o.id,doc);
  result:=result||jsonb_build_object('advertisingEvidence',a);
  if a->>'status'='review' then
   problems:=array_append(problems,'Saved advertising attribution requires reconciliation');
  elsif a->>'status'='linked-amount' then
   fee_gaps:=array_append(fee_gaps,'Advertising provider completeness and credit coverage unverified');
  end if;
 end if;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);
 -- Provider evidence of zero needs a verified completeness contract, which
 -- the held provider adapter does not yet supply. Accept audited manual
 -- statement references and preserve generic legacy zeros as unresolved.
 if exists(select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge'
     and (fee->>'category'='advertising' or (fee->'includes') ? 'advertising'
          or fee->>'category' in ('payment','marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor')='0' or exists(
      select from jsonb_array_elements(calc->'fees') amount
      where amount->>'id'=fee->>'id' and amount->>'minor'='0'))
     and (fee->>'state' is distinct from 'confirmed' or fee->>'actualMinor' is distinct from '0'
       or doc->>'feesComplete' is distinct from 'true'
       or coalesce(fee->>'source','') !~ '^Admin verified zero fee against: [A-Za-z0-9][A-Za-z0-9 /._#-]{5,119}$'
       or coalesce(jsonb_array_length(fee->'includes'),0)<>0)) then
  fee_gaps:=array_append(fee_gaps,'Zero fee requires a specific statement or receipt reference');
 end if;
 if (calc->>'refundMinor')::numeric<>coalesce(o.refunded_pence,0) or
    (o.payment_status='refunded' and o.refunded_pence is distinct from o.total_pence) or
    (o.payment_status='partially_refunded' and (coalesce(o.refunded_pence,0)<=0 or o.refunded_pence>=o.total_pence)) or (doc->>'actualPaidMinor')::numeric<>o.total_pence then
  problems:=array_append(problems,'Payment or refund differs from order');end if;
 if cardinality(fee_gaps)>0 then
  calc:=calc||jsonb_build_object('unknown',(calc->'unknown')||to_jsonb(fee_gaps),
   'partialMinor',coalesce(nullif(calc->'partialMinor','null'::jsonb),calc->'contributionMinor'),
   'directCostsMinor',null,'feesMinor',null,'contributionMinor',null,'marginBps',null);
 end if;
 calc:=calc||jsonb_build_object('materialOnlyMinor',material_total);
 calc:=calc||jsonb_build_object('transactionMinor',(select case when bool_and(c->>'minor' is not null) then sum((c->>'minor')::bigint) end
   from jsonb_array_elements(calc->'fees') c join jsonb_array_elements(doc->'fees') x on x->>'id'=c->>'id'
   where x->>'category' in ('marketplace','payment')),
  'discountDisplayMinor',case when doc#>>'{discount,kind}'='included' then (doc#>>'{discount,minor}')::bigint
  else (calc->>'orderDiscountMinor')::bigint end + (select sum(coalesce((x->>'discountMinor')::bigint,0)) from jsonb_array_elements(doc->'lines') x));
 if cardinality(problems)>0 then calc:=calc||jsonb_build_object('conflicts',(calc->'conflicts')||to_jsonb(problems),'contributionMinor',null,'partialMinor',null,'marginBps',null);end if;
 return result||jsonb_build_object('document',doc,'calculation',calc,'acquisition',traces,'fulfilment',costs,
 'kind',case when calc->'conflicts'<>'[]' then 'review' when calc->'unknown'<>'[]' then case when calc->>'partialMinor' is null then 'unknown' else 'partial' end
 when calc->'provisional'<>'[]' then 'estimated' else 'complete' end);
exception when insufficient_privilege then raise;
 when others then return result||jsonb_build_object('kind','unavailable','reason','Evidence read or validation failed ('||SQLSTATE||'). Refresh and review source.');
end $$;
revoke all on function eclipse_finance.nexus_b1_row(public.orders) from public,anon,authenticated,service_role;

-- runtime/nexus-core/forge/candidate.sql 32e76437fafa8a5a449656091ebdddb6af419c45

create function ironclad69.nexus_stock(p_component text) returns jsonb
language sql stable set search_path='' as $pool$
 with units as (
  select b.remaining,b.quantity,
   case when b.origin='receipt' and b.cost_minor>=0 and b.remaining<=b.quantity
    and po.state in ('partial','received') and l.component_id=b.component_id
    and l.received between b.quantity and l.quantity
    and not exists(select from ironclad69.opening_evidence e where e.batch_id=b.id)
    then b.cost_minor end landed
  from ironclad69.batches b
  left join ironclad69.receipts r on r.id=b.receipt_id
  left join ironclad69.purchase_orders po on po.id=r.po_id
  left join ironclad69.purchase_lines l on l.id=b.line_id and l.po_id=po.id
  where b.component_id=p_component and b.remaining>0
 ), pool as (
  select coalesce(sum(remaining),0) units,coalesce(sum(remaining) filter(where landed is not null),0) covered,
   round(sum(remaining::numeric*landed/nullif(quantity,0))*10000/nullif(sum(remaining) filter(where landed is not null),0)) rate
  from units
 ), stock as (
  select (select quantity from public.inventory where component_id=p_component) physical,
   dominion79.unavailable(p_component) blocked,
   (select coalesce(sum(l.quantity),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
    where l.component_id=p_component and h.state='held') held,
   (select coalesce(sum(p.quantity),0) from dominion79.provenance p join dominion79.holds h using(order_id)
    where p.component_id=p_component and h.state='consumed') consumed
 )
 select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,
  'unitMicro',case when units=physical then rate end,
  'coverage',case when physical is null then 'missing' when units<>physical then 'unreconciled'
   when covered=0 then 'unknown' when covered<units then 'partial' else 'full' end,
  'basis',case when units=physical and covered>0 then 'estimated_landed' else 'unknown' end,
  'onHand',physical,'reserved',held,'protected',blocked-held,'consumedDominion',consumed,
  'available',case when physical>=blocked and held<=blocked then physical-blocked end,
  'balanceDelta',physical-units) from stock cross join pool
$pool$;
revoke all on function ironclad69.nexus_stock(text) from public,anon,authenticated,service_role;
do $guard$
declare src text:=pg_get_functiondef('public.ironclad69_weighted(text[])'::regprocedure);
before_block text:=$before$ironclad69.weighted_pool(id)$before$;
after_block text:=$after$ironclad69.nexus_stock(id)$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Unexpected dependency: public.ironclad69_weighted(text[])';end if;
 execute replace(src,before_block,after_block);
end $guard$;

create function ironclad69.nexus_acquisition(o public.orders,doc jsonb) returns jsonb language plpgsql stable set search_path='' as $private$
declare
 result jsonb; calc jsonb; problems text[]:='{}'; idx int:=0;
 item jsonb; ln jsonb; exact jsonb; frozen jsonb; estimates jsonb; pick jsonb;
 micro numeric; quantity int; pid text; sku text; provenance text; confirmed boolean;
 material boolean; aggregate_trace boolean; material_minor numeric;
 material_total numeric; required_fee text; fee_gaps text[]:='{}'; restricted boolean; traces jsonb:='[]'; a jsonb; key text;

begin
 exact:=public.ironclad69_cost_read(o.id);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId','dominionSetId'],false) or item ?| array['exactUnitIds','matchedSetId','dominionSetId'];
  confirmed:=false;micro:=null;provenance:=null;
  select jsonb_agg(r) into a from jsonb_array_elements(exact) r where (r->>'line_index')::int=idx;
  pick:=a->0;
  if jsonb_array_length(a)>1 or (pick is not null and ((pick->>'component_id') is distinct from pid or
   (pick->>'quantity')::int is distinct from quantity or coalesce(pick->>'basis','') not in ('allocated_batch','verified_physical_trace'))) then
    problems:=array_append(problems,'Ambiguous allocation '||idx);
  elsif pick is not null then
   micro:=round(coalesce((pick->>'line_cost_minor')::numeric*10000/quantity,
    (pick->>'batch_total_minor')::numeric*10000/(pick->>'batch_quantity')::numeric));
   confirmed:=pick->>'basis'='verified_physical_trace';
   provenance:=pick->>'basis';
   if micro is null then problems:=array_append(problems,'Incomplete allocation '||idx);end if;
  elsif not restricted and ln->>'costState'='unknown' then
   select r into pick from jsonb_array_elements(frozen) r where (r->>'line_index')::int=idx;
   if pick is null and item->>'type'='component' and item->>'currency'='GBP'
    and item#>>'{snapshot,sku}'=sku and item#>>'{snapshot,componentId}'=pid and item#>'{snapshot,stockRequirements}' is null
    and (sku ~ '^AI-[A-Z0-9-]+-S01$' or (pid=sku and pid in ('bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600'))
     or ('{"AI-TB-CLASSIC-1NF":"bleed-cap","AI-TB-DUNCAN-1NF-150K":"bleed-duncan","AI-TB-PREMIUM-225P-1NF-150K":"bleed-premium","AI-TB-PRS-180PF":"bleed-prs"}'::jsonb->>sku)=pid) then
    estimates:=ironclad69.nexus_stock(pid);
    if estimates->>'unitMicro' is not null then
     pick:=jsonb_build_object('component_id',pid,'quantity',quantity,'unit_micro',estimates->'unitMicro','coverage',estimates->'coverage');
    end if;
    provenance:='current weighted estimate';
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  material:=exists(select from ironclad69.opening_evidence e join ironclad69.batches b on b.id=e.batch_id
   where (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id'));
  if ln->>'costState'='unknown' and micro is not null then
   confirmed:=confirmed and not material;
   if material then provenance:='Opening basis unverified, possibly material only';end if;
   ln:=ln||jsonb_build_object('unitCostMicro',micro,'costState',case when confirmed then 'confirmed' else 'estimated' end,
    'costSource','IRONCLAD '||provenance,'costProvenance',jsonb_build_object('basis',case when confirmed then 'historical_snapshot' else 'current_estimate' end));
  elsif confirmed and micro is distinct from (ln->>'unitCostMicro')::numeric then
   problems:=array_append(problems,'Saved cost differs from exact allocation '||idx);
  end if;
  material_minor:=null;
  if concat_ws(' ',ln->>'costSource',ln#>>'{costProvenance,notes}') ~* 'material[ -]only|raw[ -]materials?' then
   material_minor:=round((ln->>'unitCostMicro')::numeric*quantity/10000);
   if material_minor is not null then material_total:=coalesce(material_total,0)+material_minor;end if;
   provenance:='Material only; full landed acquisition unknown';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Material only; full landed acquisition unknown','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'coverage',pick->'coverage','provenance',
    case when material_minor is not null then 'material_only'
     when ln->>'costState'='confirmed' and confirmed and micro=(ln->>'unitCostMicro')::numeric and not material then 'exact_historical_allocation'
     when ln->>'costState'='confirmed' then 'verified_landed'
     when ln->>'costState'='estimated' then 'estimated_landed' else 'unknown' end,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
 return jsonb_build_object('document',doc,'traces',traces,'material',material_total,'issues',problems);
end $private$;
revoke all on function ironclad69.nexus_acquisition(public.orders,jsonb) from public,anon,authenticated,service_role;
do $guard$
declare src text:=pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
before_block text:=$before$ exact:=public.ironclad69_cost_read(o.id);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId'],false) or item ?| array['exactUnitIds','matchedSetId'];
  confirmed:=false;micro:=null;provenance:=null;
  select jsonb_agg(r) into a from jsonb_array_elements(exact) r where (r->>'line_index')::int=idx;
  pick:=a->0;
  if jsonb_array_length(a)>1 or (pick is not null and ((pick->>'component_id') is distinct from pid or
   (pick->>'quantity')::int is distinct from quantity or coalesce(pick->>'basis','') not in ('allocated_batch','verified_physical_trace'))) then
    problems:=array_append(problems,'Ambiguous allocation '||idx);
  elsif pick is not null then
   micro:=round(coalesce((pick->>'line_cost_minor')::numeric*10000/quantity,
    (pick->>'batch_total_minor')::numeric*10000/(pick->>'batch_quantity')::numeric));
   confirmed:=pick->>'basis'='verified_physical_trace';
   provenance:=pick->>'basis';
   if micro is null then problems:=array_append(problems,'Incomplete allocation '||idx);end if;
  elsif not restricted and ln->>'costState'='unknown' then
   select r into pick from jsonb_array_elements(frozen) r where (r->>'line_index')::int=idx;
   if pick is null and item->>'type'='component' and item->>'currency'='GBP'
    and item#>>'{snapshot,sku}'=sku and item#>>'{snapshot,componentId}'=pid and item#>'{snapshot,stockRequirements}' is null
    and (sku ~ '^AI-[A-Z0-9-]+-S01$' or (pid=sku and pid in ('bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600'))
     or ('{"AI-TB-CLASSIC-1NF":"bleed-cap","AI-TB-DUNCAN-1NF-150K":"bleed-duncan","AI-TB-PREMIUM-225P-1NF-150K":"bleed-premium","AI-TB-PRS-180PF":"bleed-prs"}'::jsonb->>sku)=pid) then
    estimates:=coalesce(estimates,ironclad69.average_order_lines(o.items,null,true));
    select r into pick from jsonb_array_elements(estimates) r where (r->>'line_index')::int=idx;
    provenance:='current weighted estimate';
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  material:=exists(select from ironclad69.opening_evidence e join ironclad69.batches b on b.id=e.batch_id
   where (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id'));
  if ln->>'costState'='unknown' and micro is not null then
   confirmed:=confirmed and not material;
   if material then provenance:='Opening basis unverified, possibly material only';end if;
   ln:=ln||jsonb_build_object('unitCostMicro',micro,'costState',case when confirmed then 'confirmed' else 'estimated' end,
    'costSource','IRONCLAD '||provenance,'costProvenance',jsonb_build_object('basis',case when confirmed then 'historical_snapshot' else 'current_estimate' end));
  elsif confirmed and micro is distinct from (ln->>'unitCostMicro')::numeric then
   problems:=array_append(problems,'Saved cost differs from exact allocation '||idx);
  end if;
  material_minor:=null;
  if concat_ws(' ',ln->>'costSource',ln#>>'{costProvenance,notes}') ~* 'material[ -]only|raw[ -]materials?' then
   material_minor:=round((ln->>'unitCostMicro')::numeric*quantity/10000);
   if material_minor is not null then material_total:=coalesce(material_total,0)+material_minor;end if;
   provenance:='Material only; full landed acquisition unknown';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Material only; full landed acquisition unknown','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
$before$;
after_block text:=$after$ a:=ironclad69.nexus_acquisition(o,doc);
 doc:=a->'document';traces:=a->'traces';material_total:=(a->>'material')::numeric;
 problems:=problems||array(select jsonb_array_elements_text(a->'issues'));
$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Unexpected dependency: eclipse_finance.nexus_b1_row(public.orders)';end if;
 execute replace(src,before_block,after_block);
end $guard$;


-- runtime/nexus-core/chain/candidate.sql 2c44a053c412142d8ddb185a1ab2973fb007445c


create function quartermaster79.nexus_fulfilment(o public.orders) returns jsonb language plpgsql stable set search_path='' as $private$
declare
 problems text[]:='{}';
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';

begin
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
 if (pack.actual_material_minor is not null and hist.packaging_minor is not null and pack.actual_material_minor<>hist.packaging_minor)
   or (post.minor is not null and hist.postage_minor is not null and post.minor<>hist.postage_minor) then
   problems:=array_append(problems,'Conflicting QUARTERMASTER sources');
 end if;
 return costs||jsonb_build_object('orderId',o.id,'issues',problems,'orderStatus',o.status,
  'payment',o.payment_status,'trackingRecorded',nullif(trim(pack.tracking),'') is not null,
  'revision',encode(sha256(convert_to(jsonb_build_array(o.id,o.status,o.payment_status,o.refunded_pence,
    to_jsonb(pack),to_jsonb(post),to_jsonb(hist))::text,'UTF8')),'hex'));
end $private$;
revoke all on function quartermaster79.nexus_fulfilment(public.orders) from public,anon,authenticated,service_role;
do $guard$
declare src text:=pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
before_block text:=$before$ select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
$before$;
after_block text:=$after$ costs:=quartermaster79.nexus_fulfilment(o);
 problems:=problems||array(select jsonb_array_elements_text(costs->'issues'));
$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Unexpected dependency: eclipse_finance.nexus_b1_row(public.orders)';end if;
 execute replace(src,before_block,after_block);
end $guard$;


-- runtime/nexus-ascension/heavy/forge-integrity.sql b513a705b7519c9818edee8fb58fe154e3d564ee
-- Isolated supplemental stock read contract, not a new reservation authority.
-- Reuse the sealed Forge function and the existing DOMINION guard.
do $guard$
declare src text:=pg_get_functiondef('ironclad69.nexus_stock(text)'::regprocedure);
 before_block text:=$before$ select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,$before$;
 after_block text:=$after$ , integrity as (
 select
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held' and (l.picked_units is null or l.quantity<0 or cardinality(l.picked_units)>l.quantity)) malformed,
  (select count(*) from (
   select u from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u where l.component_id=p_component and h.state='held'
   group by u having count(*)>1
  ) duplicates) duplicates,
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u
   where l.component_id=p_component and h.state='held' and not exists(
    select 1 from dominion79.active_units a join ironclad69.measurements m on m.id=a.unit_id
    join ironclad69.batches b on b.id=m.batch_id
    join ironclad69.set_members sm on sm.unit_id=m.id and sm.active
    join ironclad69.sets st on st.id=sm.set_id and st.state='allocated'
    where a.unit_id=u and a.order_id=l.order_id and b.component_id=p_component
      and st.component_id=p_component and m.quality='accepted'
   )) invalid_picks,
  (select coalesce(sum(cardinality(l.picked_units)),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held') picked
 )
 select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Forge integrity anchor mismatch';end if;
 src:=replace(src,before_block,after_block);
 before_block:=$before$'available',case when physical>=blocked and held<=blocked then physical-blocked end,
  'balanceDelta',physical-units) from stock cross join pool$before$;
 after_block:=$after$'available',case when physical>=blocked and held<=blocked and malformed=0 and duplicates=0 and invalid_picks=0 then physical-blocked end,
  'balanceDelta',physical-units,'exactPicked',picked,
  'reservationIntegrity',case when malformed>0 or duplicates>0 or invalid_picks>0 or held>blocked or physical<blocked then 'review' else 'consistent' end,
  'reservationIssues',jsonb_build_object('malformedLines',malformed,'duplicateUnits',duplicates,'invalidPicks',invalid_picks))
  from stock cross join pool cross join integrity$after$;
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Forge availability anchor mismatch';end if;
 execute replace(src,before_block,after_block);
end $guard$;

-- runtime/nexus-ascension/heavy/chain-reader.sql 50dd0268c6f8a0c3a72c8e503997791cb0bc5e70
-- Connect the existing command evidence RPC to Chain's shared fulfilment read contract.
-- Preserve existing acquisition keys and manual/saved documents. Conflicts cannot offer a new confirmed packing/postage amount.
do $guard$
declare src text:=pg_get_functiondef('public.command63_financial_evidence(uuid)'::regprocedure);
 a text;b text;
begin
 a:='result jsonb; acquisition_rows jsonb; estimate_rows jsonb;';
 b:='result jsonb; acquisition_rows jsonb; estimate_rows jsonb; fulfilment jsonb;';
 if array_length(string_to_array(src,a),1)<>2 then raise exception 'Chain reader declaration drift';end if;
 src:=replace(src,a,b);
 a:=$old$ select * into k from quartermaster79.packing where order_id=p_order_id and state='packed';
 select * into p from quartermaster79.postage_evidence where order_id=p_order_id;
 select * into h from quartermaster79.historical_packaging where order_id=p_order_id;$old$;
 b:=$new$ fulfilment:=quartermaster79.nexus_fulfilment(o);$new$;
 if array_length(string_to_array(src,a),1)<>2 then raise exception 'Chain reader source drift';end if;
 src:=replace(src,a,b);
 a:=$old$  'packaging',case when k.actual_material_minor is not null then jsonb_build_object('minor',k.actual_material_minor,'state','confirmed',
    'source','QUARTERMASTER packing '||k.order_id||' batch '||k.purchase_id)
   when h.packaging_minor is not null then jsonb_build_object('minor',h.packaging_minor,'state',h.cost_state,
     'source','QUARTERMASTER historical packaging '||h.order_id) else null end,
  'shipping',case when p.minor is not null then jsonb_build_object('minor',p.minor,'state','confirmed','source','QUARTERMASTER postage '||p.id)
   when h.postage_minor is not null then jsonb_build_object('minor',h.postage_minor,'state','confirmed',
     'source','QUARTERMASTER historical postage '||h.order_id) else null end);$old$;
 b:=$new$  'packaging',case when fulfilment->'issues'='[]'::jsonb then fulfilment->'packaging' end,
  'shipping',case when fulfilment->'issues'='[]'::jsonb then fulfilment->'shipping' end,
  'fulfilmentRevision',fulfilment->'revision','fulfilmentIssues',fulfilment->'issues');$new$;
 if array_length(string_to_array(src,a),1)<>2 then raise exception 'Chain reader projection drift';end if;
 execute replace(src,a,b);
end $guard$;

-- runtime/nexus-ascension/d4d/overview-candidate.sql 35ce4ad97471289a8bb042f236977e07bb52e8bf
CREATE OR REPLACE FUNCTION public.marketplace116a_admin(p_actor uuid, p_env text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare seller marketplace116.connection%rowtype; r jsonb; old_row marketplace116.mapping%rowtype; saved marketplace116.mapping%rowtype;
 op text; subject_key text; listing_key text; offered_sku text; variant text; target_key text; target_kind text; query_text text;
 starts date; ends date; page integer; rows_count integer; selected text; pref marketplace116.automation%rowtype; issue jsonb;
begin
 if p_env not in ('production','sandbox') or not exists(select 1 from public.admin_members where user_id=p_actor)
  or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then
  raise exception 'Admin access required' using errcode='42501';end if;
 select * into seller from marketplace116.connection where env=p_env;
 subject_key:=coalesce(seller.subject,'unconnected');
 case p_action
 when 'overview' then
  return jsonb_build_object(
   'automation',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('canEnable',
     p_env='production' and seller.expires_at>now() and c.operation is not null and a.operation in ('Order retrieval','Financial retrieval'))
     order by a.operation) from marketplace116.automation a left join marketplace116a.capabilities c using(operation)),
   'issues',(select coalesce(jsonb_agg(to_jsonb(x)-'subject'-'env'),'[]') from(
    select * from marketplace116a.issues where env=p_env and subject=subject_key and closed_at is null order by seen_at desc limit 100)x),
   'privacyPending',(select count(*) from marketplace116a.privacy_events where p_env='production' and outcome is null),
   'issueCount',(select count(*) from marketplace116a.issues where env=p_env and subject=subject_key and closed_at is null),
   'mappingNames',(select jsonb_object_agg(t.id,to_jsonb(t)) from(
    select c.id,c.name,c.sku,c.category from public.components c where c.id in(select target from marketplace116.catalogue
      union select target from marketplace116.mapping where env=p_env and subject=subject_key and kind='component')
    union all select a.id,a.name,a.sku,a.kind from public.assemblies a where a.id in
      (select target from marketplace116.mapping where env=p_env and subject=subject_key and kind='assembly')) t));
 when 'settings' then
  if p_env<>'production' then raise exception 'Production settings are read-only in the sandbox view' using errcode='42501';end if;
  op:=p_data->>'operation';
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean'
    or (p_data->>'minutes')::int not in (5,10,15,30,60) then raise exception 'Choose a supported interval';end if;
  if (p_data->>'enabled')::boolean and (p_env<>'production' or seller.expires_at is null or seller.expires_at<=now()
     or op not in ('Order retrieval','Financial retrieval')
     or not exists(select 1 from marketplace116a.capabilities c where c.operation=op)) then
     raise exception 'Verified provider capability and separate activation are required' using errcode='42501';
  end if;
  update marketplace116.automation a set enabled=(p_data->>'enabled')::boolean,minutes=(p_data->>'minutes')::int,
    revision=a.revision+1,next_due=case when (p_data->>'enabled')::boolean then now()+make_interval(mins=>(p_data->>'minutes')::int) end
  where a.operation=op and a.revision=(p_data->>'revision')::int returning * into pref;
  if not found then raise exception 'Setting changed. Refresh before saving.' using errcode='40001';end if;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'automation-setting',
     jsonb_build_object('operation',op,'interval',pref.minutes,'enabled',pref.enabled,'revision',pref.revision));
  return to_jsonb(pref);
 when 'products' then
  query_text:=lower(left(btrim(coalesce(p_data->>'q','')),80));
  target_kind:=coalesce(p_data->>'kind','component');
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]') from(
   select * from (
    select c.id,c.name,c.sku,c.category,c.individually as eligible from public.components c
     where target_kind='component' and c.active
    union all select a.id,a.name,a.sku,a.kind,true from public.assemblies a
     where target_kind='assembly' and a.active and a.kind<>'wiring-kit'
   ) y where query_text='' or strpos(lower(concat_ws(' ',y.name,y.sku,y.category)),query_text)>0
   order by y.name,y.id limit 30) x);
 when 'mapping' then
  listing_key:=coalesce(p_data->>'listing','');offered_sku:=lower(btrim(coalesce(p_data->>'sku','')));
  target_key:=p_data->>'target';target_kind:=p_data->>'kind';variant:=nullif(btrim(coalesce(p_data->>'variationId','')),'');
  if seller.subject is null or listing_key !~ '^[0-9]{6,20}$' or length(offered_sku)>100
   or jsonb_typeof(p_data->'active') is distinct from 'boolean' then raise exception 'A verified seller and listing are required';end if;
  if variant is not null and not exists(select 1 from marketplace116a.variations v where v.env=p_env
    and v.subject=subject_key and v.listing=listing_key and v.variation_id=variant and lower(v.sku)=offered_sku) then
    raise exception 'Retrieve genuine provider evidence for this variation first';end if;
  if exists(select 1 from marketplace116.catalogue c where c.listing=listing_key and (c.units>1 or c.issue is not null or c.target='AI-Pot-SS-AlphaMini-A500K')
    and (offered_sku='' or lower(c.sku)=offered_sku)) then raise exception 'This offer requires its existing controlled allocation route';end if;
  if not ((target_kind='component' and exists(select 1 from public.components where id=target_key and active and individually))
    or (target_kind='assembly' and exists(select 1 from public.assemblies where id=target_key and active and kind<>'wiring-kit'))) then
   raise exception 'Choose an eligible active product';end if;
  perform pg_advisory_xact_lock(hashtextextended('marketplace116a-map:'||p_env||':'||subject_key||':'||listing_key||':'||offered_sku,0));
  select * into old_row from marketplace116.mapping where env=p_env and subject=subject_key and listing=listing_key and sku=offered_sku;
  if coalesce(old_row.revision,0)<>(p_data->>'revision')::int then raise exception 'Mapping changed; reload before saving' using errcode='40001';end if;
  if old_row.revision is not null and old_row.variation_id is not null and variant is distinct from old_row.variation_id then
   raise exception 'Retain the verified variation identity. A different offer requires a separate mapping.';
  end if;
  if exists(select 1 from marketplace116.catalogue c where c.listing=listing_key and (offered_sku='' or lower(c.sku)=offered_sku or lower(c.alias)=offered_sku)
    and c.target<>target_key) then raise exception 'Historical catalogue mapping requires explicit evidence review';end if;
  insert into marketplace116.mapping(env,subject,listing,sku,kind,target,active,variation_id)
    values(p_env,subject_key,listing_key,offered_sku,target_kind,target_key,(p_data->>'active')::boolean,variant)
  on conflict(env,subject,listing,sku) do update set kind=excluded.kind,target=excluded.target,active=excluded.active,
     revision=marketplace116.mapping.revision+1,variation_id=excluded.variation_id returning * into saved;
  insert into marketplace116a.mapping_history(env,actor,prior,corrected)
   values(p_env,p_actor,case when old_row.revision is not null then to_jsonb(old_row)-'subject' end,to_jsonb(saved)-'subject');
  return to_jsonb(saved)-'subject';
 when 'variations' then
  if seller.subject is null or jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>300 then
   raise exception 'Genuine seller and bounded variation evidence required';end if;
  insert into marketplace116a.variations(env,subject,listing,variation_id,sku)
  select distinct on (x->>'listing',x->>'variationId') p_env,subject_key,x->>'listing',x->>'variationId',left(x->>'sku',100)
   from jsonb_array_elements(p_data->'rows') x
   where x->>'listing'~'^[0-9]{6,20}$' and x->>'variationId'~'^[A-Za-z0-9!_-]{1,100}$' and x->>'sku' is not null
   order by x->>'listing',x->>'variationId',x->>'sku'
   on conflict(env,subject,listing,variation_id) do update set seen_at=now()
    where marketplace116a.variations.sku=excluded.sku;
  return 'true';
 when 'locals' then
  if p_env<>'production' then return '{"rows":[],"total":0,"next":null}';end if;
  query_text:=lower(btrim(left(coalesce(p_data->>'q',''),100)));
  starts:=nullif(p_data->>'from','')::date;ends:=nullif(p_data->>'through','')::date;
  page:=greatest(0,least(9999,coalesce((p_data->>'offset')::int,0)));
  selected:=coalesce(p_data->>'status','all');
  with scoped as materialized (
   select o.id,o.reference,o.external_reference,o.order_date,o.payment_status,o.status,o.total_pence,o.subtotal_pence,o.delivery_pence,o.refunded_pence,
    case when nullif(o.external_reference,'') is null then 'missing'
      when exists(select 1 from marketplace116a.issues e where e.env=p_env and e.subject=subject_key and e.ref=o.external_reference and e.closed_at is null)
        then 'attention'
      when exists(select 1 from marketplace116.financial_evidence e where e.env=p_env and e.subject=subject_key and e.source->>'ref'=o.external_reference
          and (e.attribution_state='conflict' or (marketplace116.d4_is_ad(e.source) and e.attribution_state<>'verified'))) then 'attention'
      when exists(select 1 from public.order_financial_records f where f.order_id=o.id
          and marketplace116.d4c_ad_preview(o.id,f.document)->>'status'='review') then 'attention'
      when exists(select 1 from marketplace116.financial_evidence e where e.env=p_env and e.subject=subject_key and e.source->>'ref'=o.external_reference
          and e.attribution_state<>'conflict' and (not marketplace116.d4_is_ad(e.source) or e.attribution_state='verified'))
        then 'evidence'
      else 'unchecked' end reconciliation
   from public.orders o where o.sales_channel='EBAY'
    and (p_data->'ids' is null or o.id::text in (select value from jsonb_array_elements_text(p_data->'ids')))
    and (query_text='' or strpos(lower(concat_ws(' ',o.reference,o.external_reference)),query_text)>0)
    and (starts is null or o.order_date>=starts) and (ends is null or o.order_date<=ends)
  ), chosen as materialized (select * from scoped where selected='all' or reconciliation=selected),
  counted as(select count(*) as total from chosen), slice as(select * from chosen order by order_date desc nulls last,id limit 60 offset page)
  select jsonb_build_object('total',counted.total,'next',case when counted.total>page+60 then page+60 end,
    'rows',(select coalesce(jsonb_agg(to_jsonb(slice) order by order_date desc nulls last,id),'[]') from slice))
   into r from counted;
  return r;
 when 'import' then
  if p_env<>'production' or seller.subject is null or seller.expires_at<=now()
   or seller.subject is distinct from p_data->>'subject' then
    raise exception 'Verified production seller required' using errcode='42501';end if;
  return marketplace116a.import_reviewed(p_actor,p_env,p_data);
 when 'issueUpsert' then
  if jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>300 then raise exception 'Invalid review batch';end if;
  insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
   select distinct on(x->>'key') p_env,subject_key,left(x->>'key',180),left(x->>'ref',100),left(x->>'kind',40),left(x->>'detail',240)
   from jsonb_array_elements(p_data->'rows') x where length(x->>'key') between 1 and 180 order by x->>'key'
   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck' then null else marketplace116a.issues.closed_at end;
  return 'true';
 when 'issueResolve' then
  update marketplace116a.issues set closed_at=now(),closed_by=p_actor,resolution='Resolved by provider recheck'
   where env=p_env and subject=subject_key and (issue_key=p_data->>'key' or issue_key in
     (select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb)))) and closed_at is null;
  return to_jsonb(found);
 when 'dismiss' then
  update marketplace116a.issues set closed_at=now(),closed_by=p_actor,resolution=ironclad69.clean(p_data->>'reason',5,240)
   where env=p_env and subject=subject_key and issue_key=p_data->>'key' and closed_at is null;
  return to_jsonb(found);
 else raise exception 'Unsupported operator action';
 end case;
end $function$;

do $checks$
begin
 if (select orders_hash from pg_temp.nexus_wave2_before) is distinct from (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o)
 or (select finance_hash from pg_temp.nexus_wave2_before) is distinct from (select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f)
 or (select inventory_hash from pg_temp.nexus_wave2_before) is distinct from (select md5(string_agg(to_jsonb(i)::text,',' order by component_id)) from public.inventory i)
 or (select batches_hash from pg_temp.nexus_wave2_before) is distinct from (select md5(string_agg(to_jsonb(b)::text,',' order by id)) from ironclad69.batches b)
 or (select evidence_hash from pg_temp.nexus_wave2_before) is distinct from (select md5(string_agg((to_jsonb(e)-'attribution_state'-'attributed_at')::text,',' order by env,subject,transaction_id)) from marketplace116.financial_evidence e) then raise exception 'Existing business fingerprint changed';end if;
 if exists(select from pg_proc p where p.oid in ('marketplace116.d4_is_ad(jsonb)'::regprocedure,'marketplace116.d4_observe(text,text,text,jsonb)'::regprocedure,'marketplace116.d4_stage(text,text,jsonb)'::regprocedure,'marketplace116.d4c_ad_preview(uuid,jsonb)'::regprocedure,'ironclad69.nexus_stock(text)'::regprocedure,'ironclad69.nexus_acquisition(public.orders,jsonb)'::regprocedure,'quartermaster79.nexus_fulfilment(public.orders)'::regprocedure,'eclipse_finance.nexus_b1_row(public.orders)'::regprocedure) and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))) then raise exception 'Private function access mismatch';end if;
 if not (select relrowsecurity from pg_class where oid='marketplace116.d4_observations'::regclass) or has_table_privilege('anon','marketplace116.d4_observations','select') or has_table_privilege('authenticated','marketplace116.d4_observations','select') or has_table_privilege('service_role','marketplace116.d4_observations','select') then raise exception 'Observation access mismatch';end if;
 if exists(select from marketplace116.financial_evidence where attribution_state<>'legacy' or attributed_at is not null) then raise exception 'Unexpected legacy attribution promotion';end if;
 if position('ironclad69.nexus_acquisition' in pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure))=0 or position('quartermaster79.nexus_fulfilment' in pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure))=0 or position('marketplace116.d4c_ad_preview' in pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure))=0 then raise exception 'Shared reader not composed';end if;
 -- Actual existing stock/packing evidence read-only, no actor substitution or provider call.
 perform ironclad69.nexus_stock(i.component_id) from public.inventory i;
 perform quartermaster79.nexus_fulfilment(o) from public.orders o;
 perform marketplace116.d4c_ad_preview(o.id,f.document) from public.orders o join public.order_financial_records f on f.order_id=o.id where o.sales_channel='EBAY';
end $checks$;
