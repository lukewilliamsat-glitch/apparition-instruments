begin;
set local lock_timeout='3s';set local statement_timeout='20s';
create schema workshop114c;
revoke all on schema workshop114c from public,anon,authenticated,service_role;
create table workshop114c.receipt(request_id uuid primary key,actor uuid not null,action text not null,input jsonb not null,result jsonb not null,created_at timestamptz not null default now());
create table workshop114c.removal(service_id text primary key,actor uuid not null,before_state jsonb not null,created_at timestamptz not null default now());
alter table workshop114c.receipt enable row level security;alter table workshop114c.removal enable row level security;
revoke all on all tables in schema workshop114c from public,anon,authenticated,service_role;
-- Audit snapshots survive permanent deletion. Operational references are checked transactionally below.
alter table workshop114a.change drop constraint change_service_id_fkey;
alter function public.workshop114a_service_save(text,integer,jsonb,uuid) set schema workshop114c;
revoke all on function workshop114c.workshop114a_service_save(text,integer,jsonb,uuid) from public,anon,authenticated,service_role;
create function public.workshop114a_service_save(p_id text,p_expected_revision integer,p_service jsonb,p_request_id uuid) returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
 perform workshop114b.actor();perform pg_catalog.pg_advisory_xact_lock(114114,1);
 if exists(select from workshop114c.removal where service_id=p_id) then raise exception 'Service was permanently deleted; create a new service identity' using errcode='22023';end if;
 return workshop114c.workshop114a_service_save(p_id,p_expected_revision,p_service,p_request_id);
end $$;
create function public.workshop114c_order(p_orders jsonb,p_request_id uuid) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=workshop114b.actor();receipt workshop114c.receipt;x jsonb;s workshop114a.service;result jsonb:='[]';
begin
 if p_request_id is null or jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)>200 or octet_length(p_orders::text)>40000 then raise exception 'Invalid ordering' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(114114,1);
 select * into receipt from workshop114c.receipt where request_id=p_request_id;
 if found then if receipt.actor<>actor or receipt.action<>'order' or receipt.input<>p_orders then raise exception 'Request identity reused' using errcode='22023';end if;return receipt.result;end if;
 if jsonb_array_length(p_orders)<>(select count(*) from workshop114a.service where status<>'archived') or (select count(distinct value->>'id') from jsonb_array_elements(p_orders))<>jsonb_array_length(p_orders) then raise exception 'Catalogue changed; reload before ordering' using errcode='40001';end if;
 for x in select value from jsonb_array_elements(p_orders) loop
 if (x-array['id','revision','display_order','category'])<>'{}'::jsonb or coalesce(x->>'revision','')!~'^[1-9][0-9]{0,8}$' or coalesce(x->>'display_order','')!~'^[0-9]{1,4}$' then raise exception 'Invalid ordering fields' using errcode='22023';end if;
 select * into s from workshop114a.service where id=x->>'id' and status<>'archived' for update;
 if not found or s.revision<>(x->>'revision')::integer or s.category is distinct from x->>'category' then raise exception 'Catalogue changed; reload before ordering' using errcode='40001';end if;
 end loop;
 if exists(select from jsonb_array_elements(p_orders) as positions(entry) group by entry->>'category',entry->>'display_order' having count(*)>1) then raise exception 'Order positions must be unique within each category' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(p_orders) loop
 select * into s from workshop114a.service where id=x->>'id';
 if s.display_order<>(x->>'display_order')::integer then
 perform workshop114c.workshop114a_service_save(s.id,s.revision,(to_jsonb(s)-array['id','revision','updated_at'])||jsonb_build_object('display_order',(x->>'display_order')::integer),gen_random_uuid());
 end if;
 end loop;
 result:=public.workshop114a_admin_catalogue();
 insert into workshop114c.receipt values(p_request_id,actor,'order',p_orders,result,now());return result;
end $$;
create function public.workshop114c_delete(p_id text,p_revision integer,p_request_id uuid) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=workshop114b.actor();s workshop114a.service;receipt workshop114c.receipt;used boolean;result jsonb;inp jsonb:=jsonb_build_object('id',p_id,'revision',p_revision);
begin
 if p_id is null or p_revision is null or p_request_id is null then raise exception 'Invalid service identity' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(114114,1);
 select * into receipt from workshop114c.receipt where request_id=p_request_id;
 if found then if receipt.actor<>actor or receipt.action<>'delete' or receipt.input<>inp then raise exception 'Request identity reused' using errcode='22023';end if;return receipt.result;end if;
 select * into s from workshop114a.service where id=p_id for update;
 if not found or s.revision<>p_revision then raise exception 'Service changed; reload before deleting' using errcode='40001';end if;
 used:=exists(select from workshop114b.record r where r.kind in ('enquiry','quotation','job') and
 (r.data::text like '%'||to_jsonb(p_id)::text||'%' or position(lower(s.name) in lower(r.data::text))>0 or exists(select from workshop114a.change a where a.service_id=p_id and position(lower(coalesce(a.before_state->>'name',a.after_state->>'name')) in lower(r.data::text))>0)));
 if used then
 perform workshop114c.workshop114a_service_save(p_id,p_revision,(to_jsonb(s)-array['id','revision','updated_at'])||'{"status":"archived"}',gen_random_uuid());
 result:=jsonb_build_object('outcome','archived','message','Archived because operational records refer to this service. Historical quotations and jobs are retained.');
 else
 insert into workshop114c.removal(service_id,actor,before_state) values(p_id,actor,to_jsonb(s));
 delete from workshop114a.service where id=p_id;
 result:=jsonb_build_object('outcome','deleted','message','Unused service deleted. Its catalogue audit snapshots remain retained.');
 end if;
 insert into workshop114c.receipt values(p_request_id,actor,'delete',inp,result,now());return result;
end $$;
revoke all on function public.workshop114a_service_save(text,integer,jsonb,uuid),public.workshop114c_order(jsonb,uuid),public.workshop114c_delete(text,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.workshop114a_service_save(text,integer,jsonb,uuid),public.workshop114c_order(jsonb,uuid),public.workshop114c_delete(text,integer,uuid) to authenticated;
notify pgrst,'reload schema';commit;
