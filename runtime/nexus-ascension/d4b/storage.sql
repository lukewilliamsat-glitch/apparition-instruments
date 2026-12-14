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
