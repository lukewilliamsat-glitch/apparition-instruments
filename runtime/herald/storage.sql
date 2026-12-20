-- Private COMMAND planning and aggregate source reports only.
begin;
create schema herald;
revoke all on schema herald from public,anon,authenticated;
create table herald.reports (
 key text primary key check (key in ('planner','traffic','search')),
 revision integer not null check(revision>0),
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=650000),
 changed_at timestamptz not null default now()
);
alter table herald.reports enable row level security;
revoke all on table herald.reports from public,anon,authenticated;
create function public.herald_workspace(p_key text,p_revision integer default null,p_document jsonb default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='4s' as $$
declare saved herald.reports;
begin
 if public.command63_finance_actor() is null then raise insufficient_privilege; end if;
 if p_key is null or p_key not in ('planner','search','traffic') then raise invalid_parameter_value; end if;
 if p_document is null and p_revision is null then
  select * into saved from herald.reports where key=p_key;
 elsif p_revision is null or p_revision<0 or p_document is null or jsonb_typeof(p_document)<>'object' then
  raise invalid_parameter_value;
 else
  if p_key='planner' then
   if jsonb_typeof(p_document->'plans') is distinct from 'array' or jsonb_typeof(p_document->'peers') is distinct from 'array'
    or p_document-'plans'-'peers'<>'{}'::jsonb or jsonb_array_length(p_document->'plans')>160 or jsonb_array_length(p_document->'peers')>120 then raise invalid_parameter_value;end if;
  else
   if p_document->>'kind' is distinct from p_key or jsonb_typeof(p_document->'rows') is distinct from 'array'
    or jsonb_typeof(p_document->'range') is distinct from 'object' or jsonb_typeof(p_document->'provider') is distinct from 'string'
    or p_document-'rows'-'range'-'provider'-'kind'<>'{}'::jsonb or jsonb_array_length(p_document->'rows')>5000 then raise invalid_parameter_value;end if;
  end if;
  if p_revision=0 then
   insert into herald.reports(key,body,revision) values(p_key,p_document,1) on conflict do nothing returning * into saved;
  else
   update herald.reports set body=p_document,revision=revision+1,changed_at=now()
    where key=p_key and revision=p_revision returning * into saved;
  end if;
  if saved.key is null then raise exception 'Refresh before saving' using errcode='PT409'; end if;
 end if;
 return jsonb_build_object('revision',coalesce(saved.revision,0),'body',saved.body,'updated',saved.changed_at);
end $$;
revoke all on function public.herald_workspace(text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.herald_workspace(text,integer,jsonb) to authenticated;
commit;
