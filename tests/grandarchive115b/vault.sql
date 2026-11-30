begin;
set local lock_timeout='3s';
create schema specimen115b;
revoke all on schema specimen115b from public,anon,authenticated,service_role;
create table specimen115b.specimen(
 id text primary key check(id~'^SV-[0-9]{3}$'),name text not null check(length(name) between 1 and 160),
 category text not null check(category in ('potentiometers','capacitors','pickups','switches','jacks','instruments','other')),
 manufacturer text not null default '',description text not null default '',
 representative boolean not null default true,state text not null default 'draft' check(state in ('draft','approved','archived')),
 permissions text not null default 'unverified_private_only' check(permissions in ('unverified_private_only','private_use_confirmed','public_reuse_confirmed')),
 geometry text check(geometry in ('SV-001','SV-002','SV-007')),public_url text,
 active_asset uuid,metadata jsonb not null default '{}',revision integer not null default 1,
 updated_at timestamptz not null default now(),
 check(octet_length(metadata::text)<500000),check(public_url is null or (permissions='public_reuse_confirmed' and public_url~'^/assets/[A-Za-z0-9_./-]+\.glb$'))
);
create table specimen115b.asset(
 id uuid primary key default gen_random_uuid(),specimen_id text not null references specimen115b.specimen,
 kind text not null check(kind in ('model','thumbnail','master','reference','datasheet')),
 path text not null unique,sha256 text not null check(sha256~'^[a-f0-9]{64}$'),bytes bigint not null check(bytes between 1 and 67108864),
 format text not null,metadata jsonb not null default '{}',actor uuid,created_at timestamptz not null default now(),
 unique(specimen_id,kind,sha256)
);
alter table specimen115b.specimen add foreign key(active_asset) references specimen115b.asset;
create index on specimen115b.asset(specimen_id,created_at);
create table specimen115b.association(
 component_id text primary key references public.components(id),specimen_id text not null references specimen115b.specimen,
 exact boolean not null default false,note text not null default '',revision integer not null default 1,actor uuid,updated_at timestamptz not null default now()
);
create index on specimen115b.association(specimen_id,component_id);
create table specimen115b.audit(request_id uuid primary key,actor uuid,action text not null,input jsonb not null,before_state jsonb,after_state jsonb,created_at timestamptz not null default now());
create table specimen115b.ticket(token_hash text primary key,specimen_id text not null references specimen115b.specimen,kind text not null,sha256 text not null,bytes bigint not null,expires timestamptz not null,used boolean not null default false);
alter table specimen115b.specimen enable row level security;
alter table specimen115b.asset enable row level security;
alter table specimen115b.association enable row level security;
alter table specimen115b.audit enable row level security;
alter table specimen115b.ticket enable row level security;
revoke all on all tables in schema specimen115b from public,anon,authenticated,service_role;
create function specimen115b.actor() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select from public.admin_members where user_id=auth.uid()) then raise exception 'Admin membership required' using errcode='42501';end if;
 return auth.uid();
end $$;
create function public.specimen115b_read(p_id text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform specimen115b.actor();
 return jsonb_build_object('specimens',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from specimen115b.specimen s where p_id is null or s.id=p_id),'[]'::jsonb),
 'assets',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from specimen115b.asset a where p_id is null or a.specimen_id=p_id),'[]'::jsonb),
 'associations',coalesce((select jsonb_agg(to_jsonb(a) order by a.component_id) from specimen115b.association a where p_id is null or a.specimen_id=p_id),'[]'::jsonb),
 'products',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'category',c.category,'manufacturer',c.manufacturer,'specs',c.specs) order by c.name) from public.components c),'[]'::jsonb),
 'audit',coalesce((select jsonb_agg(to_jsonb(a)) from (select request_id,actor,action,created_at from specimen115b.audit order by created_at desc limit 50) a),'[]'::jsonb));
end $$;
create function public.specimen115b_write(p_action text,p_data jsonb,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=specimen115b.actor();s specimen115b.specimen;a specimen115b.association;old jsonb;result jsonb;item jsonb;pid text;assetrow specimen115b.asset;
begin
 if p_request is null or p_data is null or octet_length(p_data::text)>600000 then raise exception 'Invalid request';end if;
 perform pg_advisory_xact_lock(hashtext('specimen115b-write'));
 if exists(select from specimen115b.audit where request_id=p_request) then
  if exists(select from specimen115b.audit where request_id=p_request and actor=actor_id and action=p_action and input=p_data) then return (select after_state from specimen115b.audit where request_id=p_request);end if;
  raise exception 'Request identity conflict' using errcode='40001';
 end if;
 if p_action='specimen' then
  select * into s from specimen115b.specimen where id=p_data->>'id' for update;old=to_jsonb(s);
  if coalesce(s.revision,0)<>coalesce((p_data->>'revision')::int,-1) then raise exception 'Reload: specimen changed' using errcode='40001';end if;
  if s.id is null then
   if p_data->>'id' in ('SV-003','SV-004','SV-005','SV-006','SV-014','SV-015','SV-016') then raise exception 'Reserved specimen reference';end if;
   insert into specimen115b.specimen(id,name,category) values(p_data->>'id',p_data->>'name',p_data->>'category') returning * into s;
  end if;
  if not coalesce((p_data->>'representative')::boolean,true) and nullif(coalesce(p_data->>'verified_mpn',s.metadata->>'verified_mpn'),'') is null then raise exception 'Verified MPN required for an exact specimen';end if;
  if p_data->>'state'='archived' and exists(select from specimen115b.association where specimen_id=s.id) then raise exception 'Remove referenced associations before archiving';end if;
  if p_data->>'permissions'='public_reuse_confirmed' and s.permissions<>'public_reuse_confirmed' then raise exception 'New public redistribution requires separately verified clearance; approve private inspection instead';end if;
  update specimen115b.specimen set name=left(p_data->>'name',160),description=left(coalesce(p_data->>'description',''),10000),manufacturer=left(coalesce(p_data->>'manufacturer',''),100),
   representative=coalesce((p_data->>'representative')::boolean,true),state=coalesce(p_data->>'state','draft'),
   permissions=coalesce(p_data->>'permissions',permissions),metadata=case when p_data ? 'verified_mpn' then jsonb_set(metadata,'{verified_mpn}',to_jsonb(left(coalesce(p_data->>'verified_mpn',''),160))) else metadata end,revision=revision+1,updated_at=now() where id=s.id returning * into s;result=to_jsonb(s);
 elsif p_action='associate' then
  if jsonb_typeof(p_data->'items')<>'array' or jsonb_array_length(p_data->'items') not between 1 and 200 then raise exception 'Select 1–200 products';end if;
  if (select count(distinct x->>'component_id') from jsonb_array_elements(p_data->'items') x)<>jsonb_array_length(p_data->'items') then raise exception 'Duplicate product';end if;
  old='[]';result='[]';
  for item in select value from jsonb_array_elements(p_data->'items') order by value->>'component_id' loop
   pid=item->>'component_id';select * into a from specimen115b.association where component_id=pid for update;
   if coalesce(a.revision,0)<>coalesce((item->>'revision')::int,-1) then raise exception 'Reload: association changed for %',pid using errcode='40001';end if;
   old=old||jsonb_build_array(to_jsonb(a));
   if nullif(item->>'specimen_id','') is null then delete from specimen115b.association where component_id=pid;result=result||jsonb_build_array(jsonb_build_object('component_id',pid,'removed',true));continue;end if;
   select * into s from specimen115b.specimen where id=item->>'specimen_id';
   if s.id is null or s.state='archived' or not exists(select from public.components c where c.id=pid and c.category=s.category) then raise exception 'Incompatible category or unavailable specimen';end if;
   if coalesce((item->>'exact')::boolean,false) and (s.representative or nullif(s.metadata->>'verified_mpn','') is null or not exists(select from public.components c where c.id=pid and c.specs->>'Reference'=s.metadata->>'verified_mpn' and c.manufacturer=s.manufacturer)) then raise exception 'Exact compatibility requires matching verified manufacturer and MPN';end if;
   insert into specimen115b.association(component_id,specimen_id,exact,note,actor) values(pid,s.id,coalesce((item->>'exact')::boolean,false),left(coalesce(item->>'note',''),1000),actor_id)
   on conflict(component_id) do update set specimen_id=excluded.specimen_id,exact=excluded.exact,note=excluded.note,revision=specimen115b.association.revision+1,actor=actor_id,updated_at=now() returning * into a;
   result=result||jsonb_build_array(to_jsonb(a));
  end loop;
 elsif p_action='activate' then
  select * into s from specimen115b.specimen where id=p_data->>'id' for update;
  if s.revision<>coalesce((p_data->>'revision')::int,-1) then raise exception 'Reload: specimen changed' using errcode='40001';end if;
  select * into assetrow from specimen115b.asset where id=(p_data->>'asset_id')::uuid and specimen_id=s.id and kind='model';
  if assetrow.id is null or s.geometry is not null then raise exception 'Only validated private model revisions may be selected here; approved public geometry is preserved';end if;
  old=to_jsonb(s);update specimen115b.specimen set active_asset=assetrow.id,revision=revision+1,updated_at=now() where id=s.id returning * into s;result=to_jsonb(s);
 else raise exception 'Unsupported action';end if;
 insert into specimen115b.audit(request_id,actor,action,input,before_state,after_state) values(p_request,actor_id,p_action,p_data,old,result);
 return result;
end $$;
create function public.specimen115b_public(p_product_ids text[] default null) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('schema',1,'assignments',coalesce((select jsonb_agg(jsonb_build_object('productId',a.component_id,'assetId',s.id,'geometryId',s.geometry,'url',s.public_url,'illustrative',not a.exact,'note',a.note,'revision',a.revision))
 from specimen115b.association a join specimen115b.specimen s on s.id=a.specimen_id join public.components c on c.id=a.component_id
 where c.active and s.state='approved' and s.permissions='public_reuse_confirmed' and s.public_url is not null and s.geometry in ('SV-001','SV-002','SV-007')
 and (p_product_ids is null or a.component_id=any(p_product_ids)) and (s.category='capacitors' or coalesce(c.specs->>'Type','Standard')='Standard')),'[]'::jsonb),
 'managedProducts',coalesce((select jsonb_agg(c.id) from public.components c where c.active and c.category in ('potentiometers','capacitors') and (p_product_ids is null or c.id=any(p_product_ids))),'[]'::jsonb));
$$;
create function public.specimen115b_ticket(p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare t specimen115b.ticket;
begin
 update specimen115b.ticket set used=true where token_hash=p_hash and not used and expires>now() returning * into t;
 if t.token_hash is null then raise exception 'Invalid or expired upload ticket' using errcode='42501';end if;
 return to_jsonb(t)-'token_hash';
end $$;
create function public.specimen115b_ingest(p_specimen text,p_kind text,p_path text,p_sha text,p_bytes bigint,p_format text,p_metadata jsonb,p_actor uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a specimen115b.asset;
begin
 if p_actor is not null and not exists(select from public.admin_members where user_id=p_actor) then raise exception 'Admin membership required' using errcode='42501';end if;
 if not exists(select from storage.objects where bucket_id='specimen-vault-private' and name=p_path) or p_path not like p_specimen||'/%' then raise exception 'Private object missing';end if;
 insert into specimen115b.asset(specimen_id,kind,path,sha256,bytes,format,metadata,actor) values(p_specimen,p_kind,p_path,p_sha,p_bytes,p_format,p_metadata,p_actor)
 on conflict(specimen_id,kind,sha256) do update set sha256=excluded.sha256 returning * into a;
 if p_kind='model' then update specimen115b.specimen set active_asset=coalesce(active_asset,a.id),revision=revision+1,updated_at=now() where id=p_specimen;end if;
 insert into specimen115b.audit(request_id,actor,action,input,after_state) values(gen_random_uuid(),p_actor,'upload',jsonb_build_object('specimen_id',p_specimen),to_jsonb(a));
 return to_jsonb(a);
end $$;
revoke all on all functions in schema specimen115b from public,anon,authenticated,service_role;
revoke all on function public.specimen115b_read(text),public.specimen115b_write(text,jsonb,uuid),public.specimen115b_public(text[]),public.specimen115b_ticket(text),public.specimen115b_ingest(text,text,text,text,bigint,text,jsonb,uuid) from public,anon,authenticated,service_role;
grant execute on function public.specimen115b_read(text),public.specimen115b_write(text,jsonb,uuid) to authenticated;
grant execute on function public.specimen115b_public(text[]) to anon,authenticated;
grant execute on function public.specimen115b_ticket(text),public.specimen115b_ingest(text,text,text,text,bigint,text,jsonb,uuid) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('specimen-vault-private','specimen-vault-private',false,67108864,array['model/gltf-binary','application/octet-stream','image/png','image/jpeg','image/webp','application/pdf','application/step','model/step']);
create policy specimen_vault_admin_read on storage.objects for select to authenticated using(bucket_id='specimen-vault-private' and exists(select from public.admin_members where user_id=(select auth.uid())));
commit;
