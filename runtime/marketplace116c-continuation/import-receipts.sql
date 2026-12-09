-- The existing ticket remains the authority for an import. This table retains
-- only the operational result, independently of whether the order transaction succeeds.
create table marketplace116a.import_attempts (
 id uuid primary key,
 actor uuid not null,
 subject text not null,
 provider_ref text not null check (provider_ref ~ '^[A-Za-z0-9!_-]{1,80}$'),
 stock text not null check (stock in ('review','accounted','deduct')),
 state text not null default 'pending' check (state in ('pending','imported','existing','failed')),
 code text,
 order_id uuid,
 order_reference text,
 created_at timestamptz not null default clock_timestamp(),
 finished_at timestamptz
);
create index import_attempts_recent on marketplace116a.import_attempts (actor, subject, created_at desc);
alter table marketplace116a.import_attempts enable row level security;
revoke all on marketplace116a.import_attempts from public, anon, authenticated, service_role;

create function marketplace116a.import_attempt_result(a marketplace116a.import_attempts)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('requestId',a.id,'ref',a.provider_ref,'state',a.state,'code',a.code,
   'id',a.order_id,'reference',a.order_reference,'at',coalesce(a.finished_at,a.created_at))
$$;
revoke all on function marketplace116a.import_attempt_result(marketplace116a.import_attempts) from public,anon,authenticated,service_role;

create function public.marketplace116c_import_attempts(p_actor uuid,p_subject text,p_action text,
 p_rows jsonb default '[]'::jsonb,p_id uuid default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare x jsonb; a marketplace116a.import_attempts%rowtype;
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor)
 or not exists(select 1 from marketplace116.connection where env='production' and subject=p_subject and expires_at>now())
 then raise exception 'Verified seller and Admin required' using errcode='42501'; end if;

 if p_action='recent' then
  return coalesce((select jsonb_agg(marketplace116a.import_attempt_result(r) order by r.created_at desc) from (
   select * from marketplace116a.import_attempts where actor=p_actor and subject=p_subject order by created_at desc limit 100
  ) r),'[]'::jsonb);
 end if;

 if p_action='open' then
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 10 then
   raise exception 'Select up to ten orders' using errcode='22023'; end if;
  for x in select value from jsonb_array_elements(p_rows) order by value->>'requestId' loop
   insert into marketplace116a.import_attempts(id,actor,subject,provider_ref,stock)
    values((x->>'requestId')::uuid,p_actor,p_subject,x->>'ref',x->>'stock') on conflict(id) do nothing;
   if not exists(select 1 from marketplace116a.import_attempts where id=(x->>'requestId')::uuid
    and actor=p_actor and subject=p_subject and provider_ref=x->>'ref' and stock=x->>'stock') then
    raise exception 'Import request no longer matches its original selection' using errcode='22023'; end if;
  end loop;
  return (select jsonb_agg(marketplace116a.import_attempt_result(r)) from marketplace116a.import_attempts r
   where r.id in(select (value->>'requestId')::uuid from jsonb_array_elements(p_rows)));
 end if;

 if p_action='fail' and p_code in ('stock-review','provider-unavailable','missing-order','review-changed',
   'staging-failed','retry-after-check') then
  update marketplace116a.import_attempts set state='failed',code=p_code,finished_at=clock_timestamp()
   where id=p_id and actor=p_actor and subject=p_subject and state='pending';
  select * into a from marketplace116a.import_attempts where id=p_id and actor=p_actor and subject=p_subject;
  if found then return marketplace116a.import_attempt_result(a); end if;
 end if;

 raise exception 'Import outcome unavailable' using errcode='22023';
end $$;
revoke all on function public.marketplace116c_import_attempts(uuid,text,text,jsonb,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116c_import_attempts(uuid,text,text,jsonb,uuid,text) to service_role;

create function public.marketplace116c_commit_import(p_attempt uuid,p_ticket uuid)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='12s' set lock_timeout='3s' as $$
declare a marketplace116a.import_attempts%rowtype;
 t marketplace116a.commercial_tickets%rowtype; result jsonb; reason text; detail text;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid())
 then raise exception 'Admin required' using errcode='42501'; end if;

 select * into a from marketplace116a.import_attempts where id=p_attempt and actor=auth.uid() for update;
 if not found or not exists(select 1 from marketplace116.connection where env='production' and subject=a.subject and expires_at>now())
 then raise exception 'Verified seller and original import selection required' using errcode='42501'; end if;
 if a.state<>'pending' then return marketplace116a.import_attempt_result(a); end if;
 select * into t from marketplace116a.commercial_tickets where id=p_ticket and actor=a.actor and subject=a.subject
  and provider_ref=a.provider_ref and proof#>>'{order,requestId}'=a.id::text and receipt is null for update;
 if not found or a.stock='review' then raise exception 'Matching stock review ticket required' using errcode='22023'; end if;

 -- A subtransaction rolls back the order, stock and financial side effects
 -- together while the outer transaction can still save a safe failure result.
 begin
  result:=public.marketplace116b_commit_commercial(p_ticket,a.stock);
  if result->>'id' is null or result->>'reference' is null
  then raise exception 'Import did not return a receipt'; end if;
 exception
  when lock_not_available or deadlock_detected or serialization_failure then reason:='stock-busy';
  when others then
   get stacked diagnostics detail = message_text;
   reason:=case
     when detail in ('Insufficient stock','Insufficient stock for paid Order; manual fulfilment required') then 'insufficient-stock'
     when detail='Review the account privacy case before importing this order' then 'privacy-review'
     when sqlstate='22023' then 'review-changed'
     else 'transaction-rejected' end;
 end;

 if reason is not null then
  update marketplace116a.import_attempts set state='failed',code=reason,finished_at=clock_timestamp()
   where id=a.id returning * into a;
  delete from marketplace116a.commercial_tickets where id=p_ticket and receipt is null;
 else
  update marketplace116a.import_attempts set state=case when result->>'duplicate'='true' then 'existing' else 'imported' end,
   order_id=(result->>'id')::uuid,order_reference=result->>'reference',finished_at=clock_timestamp() where id=a.id returning * into a;
 end if;
 return marketplace116a.import_attempt_result(a);
end $$;
revoke all on function public.marketplace116c_commit_import(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116c_commit_import(uuid,uuid) to authenticated;
