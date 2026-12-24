create schema bulletin;
revoke all on schema bulletin from public,anon,authenticated;
create table bulletin.members(id uuid primary key default gen_random_uuid(),email text unique not null,state text default 'pending',requested timestamptz default now(),confirmed timestamptz,withdrawn timestamptz,proof bytea,stop uuid unique default gen_random_uuid(),consent text default 'Workshop news, product releases and offers by email · v1');
create table bulletin.issues(id uuid primary key default gen_random_uuid(),subject text not null,body text not null,editor uuid not null,revision uuid default gen_random_uuid(),edited timestamptz default now(),started timestamptz);
create table bulletin.outbox(issue uuid references bulletin.issues,member uuid references bulletin.members,consent_at timestamptz,state text default 'waiting',touched timestamptz,primary key(issue,member));
create index on bulletin.outbox(issue,state);
alter table bulletin.members enable row level security;
alter table bulletin.issues enable row level security;
alter table bulletin.outbox enable row level security;
revoke all on all tables in schema bulletin from public,anon,authenticated;
create function public.apparition_letters(p_action text,p_data jsonb,p_actor uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 k uuid:=(p_data->>'id')::uuid; rev uuid:=(p_data->>'revision')::uuid;
 addr text:=lower(trim(p_data->>'email')); ticket uuid:=gen_random_uuid();
 m bulletin.members; i bulletin.issues; n integer; audiencesig text;
begin
 if p_action='join' then
  if addr is null or length(addr)>254 or addr !~ '^[^[:space:]<>]+@[^[:space:]<>]+[.][^[:space:]<>]+$' then raise exception 'Invalid address';end if;
  perform pg_advisory_xact_lock(66945807);
  delete from bulletin.members where state='pending' and requested<now()-interval '7 days';
  if (select count(*) from bulletin.members where requested>now()-interval '1 hour')>=60 then return '{}'; end if;
  insert into bulletin.members(email,proof) values(addr,sha256(convert_to(ticket::text,'UTF8')))
  on conflict(email) do update set proof=excluded.proof,requested=now()
  where members.state<>'active' and members.requested<now()-interval '15 minutes' returning * into m;
  if found then return jsonb_build_object('ticket',ticket);end if;
  return '{}';
 elsif p_action='confirm' then
  update bulletin.members set state='active',confirmed=clock_timestamp(),withdrawn=null,proof=null,stop=gen_random_uuid()
  where proof=sha256(convert_to(p_data->>'token','UTF8')) and requested>now()-interval '24 hours';
  return jsonb_build_object('ok',found);
 elsif p_action='stop' then
  update bulletin.members set state='removed',withdrawn=coalesce(withdrawn,now()),proof=null where stop=(p_data->>'token')::uuid;
  return jsonb_build_object('ok',found);
 end if;
 if not exists(select 1 from public.admin_members where user_id=p_actor) then raise exception 'Denied';end if;
 if p_action in ('desk','launch') then
  select count(*),md5(string_agg(id::text||confirmed::text,',' order by id)) into n,audiencesig from bulletin.members where state='active';
 end if;
 if p_action='desk' then
  return jsonb_build_object('active',n,'audience',audiencesig,
   'pending',(select count(*) from bulletin.members where state='pending'),
   'removed',(select count(*) from bulletin.members where state='removed'),
   'members',coalesce((select jsonb_agg(t) from (select id,email,state,requested,confirmed,withdrawn from bulletin.members
    where strpos(email,lower(coalesce(p_data->>'search','')))>0 and (coalesce(p_data->>'filter','')='' or state=p_data->>'filter')
    order by requested desc,id limit 51 offset greatest(0,(p_data->>'offset')::int)) t),'[]'),
   'issues',coalesce((select jsonb_agg(t) from (select a.*,b.stats from bulletin.issues a cross join lateral
    (select jsonb_object_agg(state,total) stats from (select state,count(*) total from bulletin.outbox where issue=a.id group by state) x) b
    order by edited desc) t),'[]'));
 elsif p_action='remove' then
  update bulletin.members set state='removed',withdrawn=now(),proof=null where id=k and state<>'removed';
 elsif p_action='save' then
  if coalesce(length(p_data->>'subject'),0) not between 1 and 120 or p_data->>'subject' ~ '[[:cntrl:]]' or coalesce(length(p_data->>'body'),0) not between 1 and 6000 then raise exception 'Invalid draft'; end if;
  if k is null then insert into bulletin.issues(subject,body,editor) values(p_data->>'subject',p_data->>'body',p_actor) returning id into k;
  else
   update bulletin.issues set subject=p_data->>'subject',body=p_data->>'body',editor=p_actor,edited=now(),revision=gen_random_uuid()
   where id=k and revision=rev and started is null;
   if not found then raise exception 'Stale draft';end if;
  end if;
 elsif p_action='discard' then
  delete from bulletin.issues where id=k and revision=rev and started is null;
 elsif p_action='launch' then
  if n=0 or audiencesig is distinct from (p_data->>'audience') or n is distinct from (p_data->>'count')::integer then raise exception 'Audience changed';end if;
  update bulletin.issues set started=now(),edited=now(),editor=p_actor where id=k and revision=rev and started is null;
  if not found then raise exception 'Already started';end if;
  insert into bulletin.outbox(issue,member,consent_at) select k,id,confirmed from bulletin.members where state='active';
  if (select md5(string_agg(member::text||consent_at::text,',' order by member)) from bulletin.outbox where issue=k) is distinct from audiencesig then raise exception 'Audience changed';end if;
 elsif p_action='claim' then
  select * into i from bulletin.issues where id=k and started is not null for update;
  if not found then raise exception 'Missing issue';end if;
  update bulletin.outbox o set state='skipped',touched=now() from bulletin.members a where o.member=a.id and o.issue=k and o.state='waiting' and (a.state<>'active' or a.confirmed is distinct from o.consent_at);
  select a.* into m from bulletin.outbox o join bulletin.members a on o.member=a.id where o.issue=k and o.state='waiting' and a.state='active' and a.confirmed=o.consent_at order by a.id limit 1 for update of a;
  if not found then return '{}';end if;
  update bulletin.outbox set state='unknown',touched=now() where issue=k and member=m.id;
  return jsonb_build_object('member',m.id,'email',m.email,'token',m.stop,'subject',i.subject,'body',i.body);
 elsif p_action='finish' and p_data->>'result' in ('accepted','failed','unknown') then
  update bulletin.outbox set state=p_data->>'result',touched=now() where issue=k and member=(p_data->>'member')::uuid and state='unknown';
 else raise exception 'Unsupported';end if;
 return jsonb_build_object('id',k);
end;$$;
revoke all on function public.apparition_letters(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.apparition_letters(text,jsonb,uuid) to service_role;