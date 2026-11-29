begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
create schema workshop114a;
revoke all on schema workshop114a from public,anon,authenticated,service_role;
create table workshop114a.service(
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 name text not null check(length(trim(name)) between 2 and 160),
 description text not null check(length(description)<=1200),
 category text not null check(category in ('setup','fretwork','electronics','packages')),
 pricing text not null check(pricing in ('fixed','from','quote')),
 price_pence integer check(price_pence between 0 and 10000000),
 display_order integer not null check(display_order between 0 and 9999),
 status text not null check(status in ('published','hidden','archived')),
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now(),
 check((pricing='quote' and price_pence is null) or (pricing<>'quote' and price_pence is not null))
);
create table workshop114a.change(
 request_id uuid primary key,
 actor uuid not null,
 service_id text not null references workshop114a.service(id),
 expected_revision integer not null,
 input jsonb not null,
 before_state jsonb,
 after_state jsonb not null,
 created_at timestamptz not null default now()
);
alter table workshop114a.service enable row level security;
alter table workshop114a.change enable row level security;
revoke all on all tables in schema workshop114a from public,anon,authenticated,service_role;
create function public.workshop114a_catalogue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('schema',1,'services',coalesce(jsonb_agg(jsonb_build_object(
  'id',s.id,'name',s.name,'description',s.description,'category',s.category,'pricing',s.pricing,
  'price_pence',s.price_pence,'display_order',s.display_order) order by s.display_order,s.id),'[]'::jsonb)) into result
 from (select * from workshop114a.service where status='published' order by display_order,id limit 200) s;
 if octet_length(result::text)>400000 then raise exception 'Catalogue exceeds response limit';end if;
 return result;
end $$;
create function public.workshop114a_admin_catalogue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select from public.admin_members where user_id=auth.uid()) then
  raise exception 'Admin membership required' using errcode='42501';end if;
 return (select jsonb_build_object('schema',1,'services',coalesce(jsonb_agg(to_jsonb(s) order by s.display_order,s.id),'[]'::jsonb))
 from (select * from workshop114a.service order by display_order,id limit 200) s);
end $$;
create function public.workshop114a_service_save(p_id text,p_expected_revision integer,p_service jsonb,p_request_id uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=auth.uid();previous workshop114a.service; saved workshop114a.service; receipt workshop114a.change;
 amount integer; ordinal integer;before_json jsonb;
begin
 if actor is null or not exists(select from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501';end if;
 if p_service is null or jsonb_typeof(p_service)<>'object' or octet_length(p_service::text)>8000
  or (p_service - array['name','description','category','pricing','price_pence','display_order','status'])<>'{}'::jsonb
  or p_request_id is null or p_id is null or p_id !~ '^[a-z0-9][a-z0-9-]{0,79}$'
  or p_expected_revision is null or p_expected_revision<0 or jsonb_typeof(p_service) is distinct from 'object'
  or octet_length(p_service::text)>8000 then raise exception 'Invalid service' using errcode='22023';end if;
 if (select array_agg(key order by key) from jsonb_object_keys(p_service) key) is distinct from
  array['category','description','display_order','name','price_pence','pricing','status']::text[]
  or jsonb_typeof(p_service->'name') is distinct from 'string'
  or jsonb_typeof(p_service->'description') is distinct from 'string'
  or jsonb_typeof(p_service->'description') is distinct from 'string'
  or jsonb_typeof(p_service->'category') is distinct from 'string'
  or jsonb_typeof(p_service->'pricing') is distinct from 'string'
  or jsonb_typeof(p_service->'status') is distinct from 'string'
  or length(trim(p_service->>'name')) not between 2 and 160
  or length(p_service->>'description')>1200
  or p_service->>'category' not in ('setup','fretwork','electronics','packages')
  or p_service->>'pricing' not in ('fixed','from','quote')
  or p_service->>'status' not in ('published','hidden','archived')
  or jsonb_typeof(p_service->'display_order') is distinct from 'number'
  or (p_service->>'display_order') !~ '^[0-9]{1,4}$' then
  raise exception 'Invalid service fields' using errcode='22023';end if;
 ordinal:=(p_service->>'display_order')::integer;
 if p_service->>'pricing'='quote' then
  if jsonb_typeof(p_service->'price_pence') is distinct from 'null' then raise exception 'Quotation requires no price' using errcode='22023';end if;
 else
  if jsonb_typeof(p_service->'price_pence') is distinct from 'number'
   or (p_service->>'price_pence') !~ '^[0-9]{1,8}$' then raise exception 'Invalid price' using errcode='22023';end if;
  amount:=(p_service->>'price_pence')::integer;
  if amount>10000000 then raise exception 'Price exceeds limit' using errcode='22023';end if;
 end if;
 -- Serialise this small catalogue only. No order/inventory locks are acquired.
 perform pg_catalog.pg_advisory_xact_lock(114114,1);
 select * into receipt from workshop114a.change where request_id=p_request_id;
 if found then
  if receipt.actor<>actor or receipt.service_id<>p_id or receipt.expected_revision<>p_expected_revision or receipt.input<>p_service then
   raise exception 'Save identity already used' using errcode='22023';end if;
  return receipt.after_state;
 end if;
 select * into previous from workshop114a.service where id=p_id for update;
 if found then
  if previous.revision<>p_expected_revision then raise exception 'Service changed; reload before saving' using errcode='40001';end if;
  before_json:=to_jsonb(previous);
  update workshop114a.service set name=trim(p_service->>'name'),description=p_service->>'description',category=p_service->>'category',
   pricing=p_service->>'pricing',price_pence=amount,display_order=ordinal,status=p_service->>'status',revision=revision+1,updated_at=now()
   where id=p_id returning * into saved;
 else
  if p_expected_revision<>0 then raise exception 'Service changed; reload before saving' using errcode='40001';end if;
  if (select count(*) from workshop114a.service)>=200 then raise exception 'Catalogue limit reached' using errcode='54000';end if;
  insert into workshop114a.service(id,name,description,category,pricing,price_pence,display_order,status)
   values(p_id,trim(p_service->>'name'),p_service->>'description',p_service->>'category',p_service->>'pricing',amount,ordinal,p_service->>'status') returning * into saved;
 end if;
 perform public.workshop114a_catalogue(); -- Reject an oversized public projection atomically.
 insert into workshop114a.change(request_id,actor,service_id,expected_revision,input,before_state,after_state)
 values(p_request_id,actor,p_id,p_expected_revision,p_service,before_json,to_jsonb(saved));
 return to_jsonb(saved);
end $$;
revoke all on function public.workshop114a_catalogue(),public.workshop114a_admin_catalogue(),public.workshop114a_service_save(text,integer,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function public.workshop114a_catalogue() to anon,authenticated;
grant execute on function public.workshop114a_admin_catalogue(),public.workshop114a_service_save(text,integer,jsonb,uuid) to authenticated;

insert into workshop114a.service(id,name,description,category,pricing,price_pence,display_order,status)
select id,name,description,category,pricing,price_pence,display_order,status from jsonb_to_recordset($seed$[{"id": "setup", "name": "Standard setup", "description": "Neck relief, action and intonation adjustments, restringing and routine setup checks.", "category": "setup", "pricing": "fixed", "price_pence": 4500, "display_order": 10, "status": "published"}, {"id": "setup-polish", "name": "Setup and fret polish", "description": "A standard setup with polishing of the existing fret surfaces.", "category": "setup", "pricing": "fixed", "price_pence": 6000, "display_order": 20, "status": "published"}, {"id": "fretwork-setup", "name": "Full fret level, crown, polish and setup", "description": "Assessed fret levelling, recrowning and polishing, followed by a complete setup.", "category": "fretwork", "pricing": "fixed", "price_pence": 12000, "display_order": 30, "status": "published"}, {"id": "standard-rewire", "name": "Full standard passive rewire", "description": "Rebuild a conventional passive circuit with the agreed controls and connections. Replacement parts are additional.", "category": "electronics", "pricing": "fixed", "price_pence": 6500, "display_order": 40, "status": "published"}, {"id": "advanced-rewire", "name": "Advanced rewire", "description": "More involved wiring and switching to an agreed specification, including suitable coil-split, phase or series/parallel arrangements.", "category": "electronics", "pricing": "fixed", "price_pence": 9500, "display_order": 50, "status": "published"}, {"id": "setup-rewire", "name": "Setup and full standard rewire", "description": "Combine a standard setup with a full standard passive rewire.", "category": "packages", "pricing": "fixed", "price_pence": 10000, "display_order": 60, "status": "published"}, {"id": "setup-polish-rewire", "name": "Setup, fret polish and full standard rewire", "description": "A standard setup, fret polishing and a complete standard passive rewire.", "category": "packages", "pricing": "fixed", "price_pence": 11500, "display_order": 70, "status": "published"}, {"id": "full-service", "name": "Full fret level, crown, polish, setup and standard rewire", "description": "The full fretwork and setup package, together with a standard passive rewire.", "category": "packages", "pricing": "fixed", "price_pence": 17000, "display_order": 80, "status": "published"}, {"id": "maintenance", "name": "Restringing or individual maintenance", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "setup", "pricing": "quote", "price_pence": null, "display_order": 90, "status": "published"}, {"id": "pickup-replacement", "name": "Pickup replacement", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "electronics", "pricing": "quote", "price_pence": null, "display_order": 100, "status": "published"}, {"id": "fret-polish", "name": "Standalone fret polishing", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "fretwork", "pricing": "quote", "price_pence": null, "display_order": 110, "status": "published"}, {"id": "fret-level-crown", "name": "Standalone fret levelling or crowning", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "fretwork", "pricing": "quote", "price_pence": null, "display_order": 120, "status": "published"}, {"id": "component-replacement", "name": "Individual component replacement", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "electronics", "pricing": "quote", "price_pence": null, "display_order": 130, "status": "published"}, {"id": "treble-bleed", "name": "Treble bleed installation", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "electronics", "pricing": "quote", "price_pence": null, "display_order": 140, "status": "published"}, {"id": "harness-installation", "name": "Apparition wiring harness installation", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "electronics", "pricing": "quote", "price_pence": null, "display_order": 150, "status": "published"}, {"id": "specialist", "name": "Specialist modification or a combination of services", "description": "Please enquire to discuss the work and receive an individual quotation.", "category": "electronics", "pricing": "quote", "price_pence": null, "display_order": 160, "status": "published"}]$seed$::jsonb) as x(id text,name text,description text,category text,pricing text,price_pence integer,display_order integer,status text);
notify pgrst,'reload schema';
commit;
