-- Deploy dormant lease-only HARMONY import entry; no commercial activation.
set local lock_timeout='2s';set local statement_timeout='25s';
do $gate$ begin
 if (select count(*) from supabase_migrations.schema_migrations)<>102 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '709f2e56164cd8b39fb8715386b3880d' then raise exception 'Migration drift';end if;
 if md5(pg_get_functiondef('public.marketplace116c_commit_import(uuid,uuid)'::regprocedure))<>'17a053007f709a89b4a3dc24cea4cb44' or md5(pg_get_functiondef('public.marketplace116b_commit_commercial(uuid,text)'::regprocedure))<>'e65602f5f56a01180612f4a26da03443' or md5(pg_get_functiondef('public.marketplace116c_import_attempts(uuid,text,text,jsonb,uuid,text)'::regprocedure))<>'3da13f69db39e147c7e8b660a0f890be' or md5(pg_get_functiondef('public.marketplace116b_stage_commercial(uuid,uuid,text,jsonb)'::regprocedure))<>'cd7c21d6fffeb24eef9365ee672ed558' then raise exception 'HARMONY dependency drift';end if;
 if to_regprocedure('public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)') is not null then raise exception 'Command already present';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.order_financial_revisions,public.order_financial_requests,public.inventory,ironclad69.batches,marketplace116.automation,marketplace116a.capabilities,marketplace116a.jobs,marketplace116.link,marketplace116.activity,marketplace116.catalogue,marketplace116.mapping,marketplace116a.privacy_events,marketplace116a.import_attempts,marketplace116a.commercial_tickets,marketplace116a.buyer_links in share mode;
do $guard$ begin
 if exists(select from marketplace116.automation where operation='Order import' and enabled) or exists(select from marketplace116a.capabilities where operation='Order import') or exists(select from marketplace116a.jobs where status in ('queued','running')) then raise exception 'Unexpected import authority or active job';end if;
end $guard$;
create temporary table autonomy_import_before(name text primary key,hash text) on commit drop;
do $capture$ declare t text;h text;begin
 for t in select name from (values ('public.orders'),('public.order_financial_records'),('public.order_financial_revisions'),('public.order_financial_requests'),('public.inventory'),('ironclad69.batches'),('marketplace116.automation'),('marketplace116a.capabilities'),('marketplace116a.jobs'),('marketplace116.link'),('marketplace116.activity'),('marketplace116.catalogue'),('marketplace116.mapping'),('marketplace116a.privacy_events'),('marketplace116a.import_attempts'),('marketplace116a.commercial_tickets'),('marketplace116a.buyer_links')) v(name) loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',t::regclass) into h;
 insert into pg_temp.autonomy_import_before values(t,h);
 end loop;
end $capture$;
-- Leased entry to the existing HARMONY commercial import transaction.
-- Only service-side freshly retrieved, paid, unfulfilled new orders may enter.
CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_import(p_job uuid,p_subject text,p_created_at timestamptz,p_observed_at timestamptz,p_proof jsonb,p_catalogue jsonb,p_mappings jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET lock_timeout TO '2s' SET statement_timeout TO '20s'
AS $function$
declare j marketplace116a.jobs%rowtype; actor uuid; seller text; ref text; request_id uuid; ticket_id uuid; opened jsonb; result jsonb; catalogue jsonb; mappings jsonb;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation<>'Order import' or j.status<>'running' or j.lease_until<=clock_timestamp()+interval '20 seconds' then raise exception 'Active import lease required' using errcode='42501';end if;
 perform 1 from marketplace116.automation a where a.operation=j.operation and a.enabled for share;
 if not found then raise exception 'Import disabled' using errcode='42501';end if;
 select c.authorizer into actor from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation for share of c,a;
 if actor is null then raise exception 'Current import capability required' using errcode='42501';end if;
 select c.subject into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if seller is null or seller is distinct from p_subject then raise exception 'Verified seller required' using errcode='42501';end if;
 if p_observed_at is null or p_created_at is null or p_observed_at not between clock_timestamp()-interval '2 minutes' and clock_timestamp()+interval '10 seconds' or p_created_at not between p_observed_at-interval '7 days' and p_observed_at then raise exception 'Fresh bounded order observation required' using errcode='22023';end if;
 if jsonb_typeof(p_proof) is distinct from 'object' or octet_length(p_proof::text)>50000 or p_proof->>'mode' is distinct from 'new' or p_proof->>'refund' is distinct from '0' or p_proof->'dispatch' is distinct from '{}'::jsonb or p_proof#>>'{order,channel}' is distinct from 'EBAY' or p_proof#>>'{order,orderDate}' is distinct from ((p_created_at at time zone 'Europe/London')::date)::text or p_proof#>>'{document,feesComplete}' is distinct from 'false' then raise exception 'Only a fresh new unrefunded sale is eligible' using errcode='22023';end if;
 ref:=p_proof#>>'{order,externalReference}';
 if ref is null or ref!~'^[A-Za-z0-9!_-]{1,80}$' then raise exception 'Exact external reference required' using errcode='22023';end if;
 request_id:=md5('autonomy-import:'||p_job::text||':'||ref)::uuid;
 ticket_id:=md5('autonomy-ticket:'||p_job::text||':'||ref)::uuid;
 if p_proof#>>'{order,requestId}' is distinct from request_id::text then raise exception 'Import request identity mismatch' using errcode='22023';end if;
 if jsonb_typeof(p_proof->'keys') is distinct from 'array' or jsonb_array_length(p_proof->'keys')<1 or exists(select from jsonb_array_elements_text(p_proof->'keys') k where k!~'^[a-f0-9]{64}$') then raise exception 'Buyer privacy identity unavailable' using errcode='22023';end if;
 lock table marketplace116.catalogue,marketplace116.mapping in share mode;
 lock table marketplace116a.privacy_events in share row exclusive mode;
 if exists(select from marketplace116a.privacy_events where outcome is null) then raise exception 'Privacy review pending' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.listing,t.sku),'[]'::jsonb) into catalogue from marketplace116.catalogue t;
 select coalesce(jsonb_agg(to_jsonb(t)-'subject'),'[]'::jsonb) into mappings from marketplace116.mapping t where t.env='production' and t.subject=seller;
 if jsonb_typeof(p_catalogue) is distinct from 'array' or catalogue is distinct from p_catalogue or jsonb_typeof(p_mappings) is distinct from 'array' or jsonb_array_length(mappings)>250 or jsonb_array_length(mappings)<>jsonb_array_length(p_mappings) or not(mappings@>p_mappings and p_mappings@>mappings) then raise exception 'Product mappings changed; retrieve again' using errcode='40001';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 opened:=public.marketplace116c_import_attempts(actor,seller,'open',jsonb_build_array(jsonb_build_object('requestId',request_id,'ref',ref,'stock','deduct')),null,null);
 if jsonb_typeof(opened) is distinct from 'array' or jsonb_array_length(opened)<>1 then raise exception 'Import receipt unavailable';end if;
 if opened#>>'{0,state}' is distinct from 'pending' then return opened->0;end if;
 if (select count(*) from marketplace116.activity a where a.action='autonomy-order-import' and a.data->>'job'=p_job::text)>=5 then raise exception 'Import batch bound reached' using errcode='22023';end if;
 if j.lease_until<=clock_timestamp()+interval '15 seconds' then raise exception 'Import lease expiring' using errcode='42501';end if;
 if not public.marketplace116b_stage_commercial(actor,ticket_id,seller,p_proof) then raise exception 'Commercial ticket unavailable';end if;
 result:=public.marketplace116c_commit_import(request_id,ticket_id);
 if result->>'state' not in ('imported','existing','failed') or result->>'state' is null then raise exception 'Final import receipt unavailable';end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-order-import',jsonb_build_object('job',p_job,'state',result->>'state','code',result->>'code'));
 return result;
end $function$;
REVOKE ALL ON FUNCTION public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb) TO service_role;

do $verify$ declare b record;h text;begin
 for b in select * from pg_temp.autonomy_import_before loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',b.name::regclass) into h;
 if h is distinct from b.hash then raise exception 'Existing rows changed: %',b.name;end if;
 end loop;
 if has_function_privilege('anon','public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)','execute') or has_function_privilege('authenticated','public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)','execute') or not has_function_privilege('service_role','public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)','execute') then raise exception 'Import ACL';end if;
 begin perform public.marketplace116a_autonomy_import('00000000-0000-0000-0000-000000000000','fixture',now(),now(),'{}','[]','[]');raise exception 'Unleased import accepted';exception when insufficient_privilege then null;end;
end $verify$;
