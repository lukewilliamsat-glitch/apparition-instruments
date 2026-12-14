-- Prototype only: isolated storage contract, not an installable production migration.
-- Canonical source row retains existing amount and linkage until reviewed.
create schema evidence_fixture;
create table evidence_fixture.current_evidence(
 env text not null, subject text not null, transaction_id text not null,
 source jsonb not null, attribution text not null check(attribution in ('unknown','legacy','verified','conflict')),
 primary key(env,subject,transaction_id));
create table evidence_fixture.observation(
 env text not null,subject text not null,transaction_id text not null,observation jsonb not null,verified_ref text,
 unique nulls not distinct(env,subject,transaction_id,observation,verified_ref));
revoke all on schema evidence_fixture from public;
revoke all on all tables in schema evidence_fixture from public;

-- verified_ref represents a server-verified exact provider linkage, NOT a client assertion.
-- The real integration must derive this from authenticated provider evidence.
create function evidence_fixture.observe(p_env text,p_subject text,p_id text,p_source jsonb,p_verified_ref text default null)
returns text language plpgsql set search_path='' as $$
declare prior evidence_fixture.current_evidence%rowtype; oldref text; newref text; nextref text; nextstate text; merged jsonb;
begin
 if p_env not in ('production','sandbox') or coalesce(p_subject,'')='' or coalesce(p_id,'')=''
 or jsonb_typeof(p_source) is distinct from 'object' or p_source->>'id' is distinct from p_id then
 raise exception 'invalid observation' using errcode='22023'; end if;
 newref:=nullif(p_source->>'ref','');
 if (newref is not null and newref !~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$') or
 (p_verified_ref is not null and (p_verified_ref !~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$' or newref is distinct from p_verified_ref)) then
 raise exception 'invalid attribution' using errcode='22023';end if;
 insert into evidence_fixture.current_evidence values(p_env,p_subject,p_id,p_source,
 case when p_verified_ref is not null then 'verified' when newref is not null then 'legacy' else 'unknown' end)
 on conflict do nothing;
 select * into strict prior from evidence_fixture.current_evidence
 where env=p_env and subject=p_subject and transaction_id=p_id for update;
 -- Preserve each distinct observation and its proof state, including sparse/conflicting replays.
 insert into evidence_fixture.observation values(p_env,p_subject,p_id,p_source,p_verified_ref) on conflict do nothing;
 oldref:=nullif(prior.source->>'ref',''); nextref:=coalesce(oldref,newref); nextstate:=prior.attribution;
 -- Sticky conflict, no automatic recovery. Inconsistent amount/category/direction must be reviewed.
 if prior.attribution='conflict' or (oldref is not null and newref is not null and oldref<>newref)
 or exists(select 1 from unnest(array['amount','kind','feeType','direction']) k
 where prior.source->k is not null and prior.source->k<>'null'::jsonb
 and p_source->k is not null and p_source->k<>'null'::jsonb and prior.source->k<>p_source->k) then
  nextstate:='conflict'; merged:=prior.source;
 else
  merged:=prior.source||jsonb_strip_nulls(p_source);
  merged:=jsonb_set(merged,'{ref}',to_jsonb(coalesce(nextref,'')),true);
  if p_verified_ref is not null then nextstate:='verified';
  elsif prior.attribution='unknown' and nextref is not null then nextstate:='legacy';end if;
 end if;
 update evidence_fixture.current_evidence set source=merged,attribution=nextstate
 where env=p_env and subject=p_subject and transaction_id=p_id;
 return nextstate;
end $$;
revoke all on function evidence_fixture.observe(text,text,text,jsonb,text) from public;
