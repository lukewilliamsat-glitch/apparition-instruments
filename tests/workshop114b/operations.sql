begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
create schema workshop114b;
revoke all on schema workshop114b from public,anon,authenticated,service_role;
create sequence workshop114b.reference;
create table workshop114b.record(
 id uuid primary key,
 kind text not null check(kind in ('customer','instrument','enquiry','quotation','job','template')),
 reference text not null unique default ('WS-'||lpad(nextval('workshop114b.reference')::text,6,'0')),
 customer_id uuid references workshop114b.record(id),
 instrument_id uuid references workshop114b.record(id),
 source_id uuid references workshop114b.record(id),
 submission_id uuid unique,
 status text not null,
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=80000),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(kind,source_id)
);
create index on workshop114b.record(kind,updated_at desc,id);
create index on workshop114b.record(instrument_id,created_at desc);
create index on workshop114b.record(customer_id);
create table workshop114b.audit(
 request_id uuid primary key, actor uuid, action text not null,
 record_id uuid not null references workshop114b.record(id),
 input jsonb not null, before_state jsonb, after_state jsonb not null,
 reason text not null default '',created_at timestamptz not null default now()
);
create index on workshop114b.audit(record_id,created_at desc);
alter table workshop114b.record enable row level security;
alter table workshop114b.audit enable row level security;
revoke all on all tables in schema workshop114b from public,anon,authenticated,service_role;
revoke all on all sequences in schema workshop114b from public,anon,authenticated,service_role;
create function workshop114b.actor() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select from public.admin_members where user_id=auth.uid()) then
 raise exception 'Admin membership required' using errcode='42501';end if;
 return auth.uid();
end $$;
create function workshop114b.validate(k text,s text,d jsonb,c uuid,i uuid) returns void language plpgsql set search_path='' as $$
declare allowed text[]; x jsonb;total bigint:=0;
begin
 if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text)>80000 or s is null then raise exception 'Invalid record' using errcode='22023';end if;
 if c is not null and not exists(select from workshop114b.record where id=c and kind='customer') then raise exception 'Choose a workshop customer' using errcode='22023';end if;
 if i is not null and not exists(select from workshop114b.record where id=i and kind='instrument' and customer_id=c) then raise exception 'Instrument does not belong to this customer' using errcode='22023';end if;
 case k
 when 'customer' then
 allowed:=array['name','email','phone','notes'];
 if coalesce(d->>'email','')<>'' and (length(d->>'email')>254 or d->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Invalid customer email' using errcode='22023';end if;
 if s not in ('active','archived') or length(trim(coalesce(d->>'name','')))<2 then raise exception 'Customer name required' using errcode='22023';end if;
 when 'instrument' then
 allowed:=array['manufacturer','model','type','serial','finish','bridge','electronics','strings','tuning','notes','previous_history'];
 if c is null or s not in ('active','archived') or length(trim(coalesce(d->>'model','')))<1 then raise exception 'Customer and instrument model required' using errcode='22023';end if;
 when 'enquiry' then
 allowed:=array['name','email','phone','message','communications','notes'];
 if s not in ('new','in_discussion','quoted','archived') or length(trim(coalesce(d->>'message','')))<2 then raise exception 'Enquiry details required' using errcode='22023';end if;
 when 'quotation' then
 allowed:=array['lines','notes','customer_notes','valid_until','acceptance','pricing_note'];
 if c is null or i is null or s not in ('draft','awaiting_approval','accepted','declined','expired','archived') then raise exception 'Quotation customer and instrument required' using errcode='22023';end if;
 if jsonb_typeof(d->'lines') is distinct from 'array' or jsonb_array_length(d->'lines') not between 1 and 60 then raise exception 'Add quotation lines' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(d->'lines') loop
 if jsonb_typeof(x) is distinct from 'object' or (x-array['id','service_id','description','category','kind','quantity','unit_pence','discount_pence','minutes','component_id','cost_pence'])<>'{}'::jsonb
 or length(trim(coalesce(x->>'description','')))<1 or length(x->>'description')>1600
 or coalesce(x->>'kind','') not in ('labour','parts','consumable')
 or coalesce(x->>'quantity','')!~'^[1-9][0-9]{0,2}$'
 or coalesce(x->>'unit_pence','')!~'^[0-9]{1,8}$'
 or coalesce(x->>'discount_pence','')!~'^[0-9]{1,8}$'
 or coalesce(x->>'minutes','')!~'^[0-9]{1,6}$'
 or (x->>'unit_pence')::bigint>10000000
 or (x->>'discount_pence')::bigint>(x->>'quantity')::bigint*(x->>'unit_pence')::bigint
 then raise exception 'Invalid quotation line' using errcode='22023';end if;
 if x ? 'service_id' and coalesce(x->>'service_id','')<>'' and not exists(select from workshop114a.service where id=x->>'service_id') then raise exception 'Unknown service' using errcode='22023';end if;
 total:=total+(x->>'quantity')::bigint*(x->>'unit_pence')::bigint-(x->>'discount_pence')::bigint;
 end loop;
 if total>100000000 then raise exception 'Quotation exceeds limit' using errcode='22023';end if;
 if coalesce(d->>'valid_until','')<>'' then perform (d->>'valid_until')::date;end if;
 if s='accepted' and length(trim(coalesce(d->>'acceptance','')))<3 then raise exception 'Record customer acceptance evidence' using errcode='22023';end if;
 when 'job' then
 allowed:=array['scope','notes','parts','tasks','estimated_minutes','labour_pence','time','intake','qc','collection','additional_work','approval_note','timer_started','links'];
 if c is null or i is null or s not in ('awaiting_instrument','received','awaiting_work','in_progress','awaiting_parts','awaiting_customer_approval','quality_control','ready_for_collection','completed','cancelled') or length(trim(coalesce(d->>'scope','')))<2 then raise exception 'Invalid job scope or associations' using errcode='22023';end if;
 if coalesce(d->>'estimated_minutes','')!~'^[0-9]{1,6}$' or coalesce(d->>'labour_pence','')!~'^[0-9]{1,9}$' then raise exception 'Invalid labour estimate' using errcode='22023';end if;
 if jsonb_typeof(d->'tasks') is distinct from 'array' or jsonb_array_length(d->'tasks')>100 or jsonb_typeof(d->'time') is distinct from 'array' or jsonb_array_length(d->'time')>300 then raise exception 'Invalid tasks or time entries' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(d->'tasks') loop
 if (x-array['id','label','done','waived','reason'])<>'{}'::jsonb or length(trim(coalesce(x->>'label','')))<1 or length(x->>'label')>300 or jsonb_typeof(x->'done') is distinct from 'boolean' or jsonb_typeof(x->'waived') is distinct from 'boolean' or (x->>'waived')::boolean and length(trim(coalesce(x->>'reason','')))<3 then raise exception 'Invalid task or waiver' using errcode='22023';end if;
 end loop;
 for x in select value from jsonb_array_elements(d->'time') loop
 if (x-array['id','minutes','note','date'])<>'{}'::jsonb or coalesce(x->>'minutes','')!~'^[1-9][0-9]{0,4}$' or length(trim(coalesce(x->>'note','')))<2 then raise exception 'Time entries require minutes and explanation' using errcode='22023';end if;
 perform (x->>'date')::date;
 end loop;
 if jsonb_typeof(d->'intake') is distinct from 'object' or ((d->'intake')-array['received_date','damage','faults','neck_frets','electronics','hardware','accessories','requested_work','observations'])<>'{}'::jsonb then raise exception 'Invalid written intake report' using errcode='22023';end if;
 if coalesce(d->'intake'->>'received_date','')<>'' then perform (d->'intake'->>'received_date')::date;end if;
 if s not in ('awaiting_instrument','cancelled') and coalesce(d->'intake'->>'received_date','')='' then raise exception 'Record instrument receipt first' using errcode='22023';end if;
 if coalesce(d->>'timer_started','')<>'' then
 perform (d->>'timer_started')::timestamptz;
 if s<>'in_progress' or (d->>'timer_started')::timestamptz>now()+interval '1 minute' then raise exception 'Timer requires work in progress' using errcode='22023';end if;
 end if;
 if s in ('ready_for_collection','completed') then
 if length(trim(coalesce(d->>'qc','')))<3 or exists(select from jsonb_array_elements(d->'tasks') t where not (t->>'done')::boolean and not (t->>'waived')::boolean) or coalesce(d->>'timer_started','')<>'' then raise exception 'Complete tasks and record QC before release' using errcode='22023';end if;
 end if;
 if s='completed' and length(trim(coalesce(d->>'collection','')))<3 then raise exception 'Record customer collection or handover' using errcode='22023';end if;
 when 'template' then
 allowed:=array['name','tasks'];
 if s not in ('active','archived') or length(trim(coalesce(d->>'name','')))<2 or jsonb_typeof(d->'tasks') is distinct from 'array' or jsonb_array_length(d->'tasks')>40 then raise exception 'Invalid template' using errcode='22023';end if;
 for x in select value from jsonb_array_elements(d->'tasks') loop
 if jsonb_typeof(x) is distinct from 'string' or length(trim(x#>>'{}')) not between 1 and 300 then raise exception 'Invalid template task' using errcode='22023';end if;
 end loop;
 else raise exception 'Invalid record type' using errcode='22023';
 end case;
 if (d-allowed)<>'{}'::jsonb then raise exception 'Unknown record fields' using errcode='22023';end if;
 -- All scalar text fields are bounded; nested job structures have a total record size bound.
 for x in select value from jsonb_each(d) where key<>all(array['lines','tasks','time','intake','parts','links']) loop
 if jsonb_typeof(x) not in ('string','number') or length(x#>>'{}')>10000 then raise exception 'Invalid field type or size' using errcode='22023';end if;
 end loop;
end $$;
create function public.workshop114b_read(p_kind text,p_id uuid default null,p_offset integer default 0,p_search text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform workshop114b.actor();
 if p_kind not in ('customer','instrument','enquiry','quotation','job','template','overview','history') or p_kind is null or p_offset is null or p_offset<0 or p_offset>1000000 or p_search is null or length(p_search)>160 then raise exception 'Invalid query' using errcode='22023';end if;
 if p_kind='overview' then
 return jsonb_build_object('schema',1,'counts',(select coalesce(jsonb_agg(x),'[]') from (select kind,status,count(*) from workshop114b.record where kind in ('enquiry','quotation','job') group by kind,status) x),'recent',(select coalesce(jsonb_agg(x),'[]') from (select id,reference,status,data->>'scope' as scope,updated_at from workshop114b.record where kind='job' and status='completed' order by updated_at desc limit 10) x),'outstanding',(select coalesce(jsonb_agg(x),'[]') from (select id,reference,status,(select count(*) from jsonb_array_elements(data->'tasks') t where not (t->>'done')::boolean and not (t->>'waived')::boolean) as remaining_tasks from workshop114b.record where kind='job' and status not in ('completed','cancelled') order by updated_at limit 20) x));
 end if;
 if p_kind='history' then
 return jsonb_build_object('schema',1,'records',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]') from (select * from workshop114b.record where instrument_id=p_id and kind='job' order by created_at desc limit 200) x));
 end if;
 select jsonb_build_object('schema',1,'records',coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id),'[]')) into result
 from (select * from workshop114b.record where kind=p_kind and (p_id is null or id=p_id) and (p_search='' or reference ilike '%'||p_search||'%' or data::text ilike '%'||p_search||'%') order by updated_at desc,id limit 50 offset p_offset) x;
 if p_id is not null then result:=result||jsonb_build_object('audit',(select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]') from (select request_id,actor,action,reason,created_at,before_state->>'status' as previous_status,after_state->>'status' as status from workshop114b.audit where record_id=p_id order by created_at desc limit 60) a));end if;
 return result;
end $$;
create function public.workshop114b_write(p_id uuid,p_revision integer,p_action text,p_record jsonb,p_request_id uuid,p_reason text default '') returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=workshop114b.actor();old workshop114b.record;r workshop114b.record;src workshop114b.record;receipt workshop114b.audit;
 d jsonb;k text;s text;c uuid;i uuid;source uuid;inp jsonb;line jsonb;svc workshop114a.service;tasks jsonb:='[]'; labels text[];label text;cat text;estimate integer:=0;labour bigint:=0;
begin
 if p_request_id is null or p_id is null or p_revision is null or p_revision<0 or p_action not in ('save','convert','correct') or p_action is null or p_reason is null or length(p_reason)>2000 or p_record is null or jsonb_typeof(p_record)<>'object' or octet_length(p_record::text)>85000 then raise exception 'Invalid write request' using errcode='22023';end if;
 inp:=jsonb_build_object('id',p_id,'revision',p_revision,'action',p_action,'record',p_record,'reason',p_reason);
 -- Workshop-only serialization ensures idempotency and conversion uniqueness, never locks stock/orders.
 perform pg_catalog.pg_advisory_xact_lock(114114,2);
 select * into receipt from workshop114b.audit where request_id=p_request_id;
 if found then
 if receipt.actor is distinct from actor or receipt.input<>inp then raise exception 'Request identity reused' using errcode='22023';end if;
 return receipt.after_state;
 end if;
 select * into old from workshop114b.record where id=p_id for update;
 if p_action='convert' then
 if old.id is null or old.revision<>p_revision then raise exception 'Record changed; reload' using errcode='40001';end if;
 select * into r from workshop114b.record where source_id=old.id and kind=case old.kind when 'enquiry' then 'quotation' when 'quotation' then 'job' end;
 if found then return to_jsonb(r);end if;
 if old.kind='enquiry' then
 k:='quotation';s:='draft';d:=p_record->'data';c:=(p_record->>'customer_id')::uuid;i:=(p_record->>'instrument_id')::uuid;
 elsif old.kind='quotation' and old.status='accepted' then
 k:='job';s:='awaiting_instrument';c:=old.customer_id;i:=old.instrument_id;
 if coalesce(old.data->>'valid_until','')<>'' and (old.data->>'valid_until')::date<current_date then raise exception 'Quotation validity expired; issue a revised quote' using errcode='22023';end if;
 for line in select value from jsonb_array_elements(old.data->'lines') loop
 estimate:=estimate+(line->>'minutes')::integer*(line->>'quantity')::integer;
 if line->>'kind'='labour' then labour:=labour+(line->>'unit_pence')::bigint*(line->>'quantity')::integer-(line->>'discount_pence')::bigint;end if;
 select category into cat from workshop114a.service where id=line->>'service_id';
 labels:=array[]::text[];
 -- Specific selected service scope controls relevant checklist tasks.
 if line->>'kind'='labour' then
 if line->>'service_id' like '%setup%' or line->>'service_id' in ('setup','full-service') then
 labels:=labels||coalesce((select array_agg(value) from workshop114b.record t cross join lateral jsonb_array_elements_text(t.data->'tasks') where t.id='114b0000-0000-4000-8000-000000000001'),array[]::text[]);end if;
 if cat='fretwork' or line->>'service_id' in ('setup-polish','setup-polish-rewire','full-service') then
 labels:=labels||array['Initial fret inspection'];
 if line->>'service_id' in ('fretwork-setup','fret-level-crown','full-service') then labels:=labels||array['Fret levelling','Crowning'];end if;
 labels:=labels||array['Fret polishing','Final fret inspection'];end if;
 if cat='electronics' or line->>'service_id' like '%rewire%' or line->>'service_id'='full-service' then
 labels:=labels||coalesce((select array_agg(value) from workshop114b.record t cross join lateral jsonb_array_elements_text(t.data->'tasks') where t.id='114b0000-0000-4000-8000-000000000004'),array[]::text[]);end if;
 end if;
 foreach label in array labels loop
 if not exists(select from jsonb_array_elements(tasks) t where t->>'label'=label) then tasks:=tasks||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'label',label,'done',false,'waived',false,'reason',''));end if;
 end loop;
 end loop;
 d:=jsonb_build_object('scope',(select string_agg(x->>'description',E'\n') from jsonb_array_elements(old.data->'lines') x),'notes','','parts',coalesce((select jsonb_agg(x) from jsonb_array_elements(old.data->'lines') x where x->>'kind'<>'labour'),'[]'::jsonb),'tasks',tasks,'estimated_minutes',estimate,'labour_pence',labour,'time','[]'::jsonb,'intake','{}'::jsonb,'qc','','collection','','additional_work','','approval_note','','timer_started','','links','{}'::jsonb);
 else raise exception 'Only enquiries or accepted quotations can convert' using errcode='22023';end if;
 perform workshop114b.validate(k,s,d,c,i);
 insert into workshop114b.record(id,kind,status,customer_id,instrument_id,source_id,data) values(gen_random_uuid(),k,s,c,i,old.id,d) returning * into r;
 if old.kind='enquiry' then
 update workshop114b.record set status='quoted',revision=revision+1,updated_at=now() where id=old.id;
 insert into workshop114b.audit(request_id,actor,action,record_id,input,before_state,after_state) select gen_random_uuid(),actor,'converted_to_quotation',old.id,jsonb_build_object('quotation_id',r.id),to_jsonb(old),to_jsonb(x) from workshop114b.record x where x.id=old.id;
 end if;
 else
 if (p_record-array['kind','status','customer_id','instrument_id','data'])<>'{}'::jsonb then raise exception 'Unknown record fields' using errcode='22023';end if;
 k:=p_record->>'kind';s:=p_record->>'status';d:=p_record->'data';c:=nullif(p_record->>'customer_id','')::uuid;i:=nullif(p_record->>'instrument_id','')::uuid;
 if old.id is not null then
 if old.revision<>p_revision or old.kind<>k then raise exception 'Record changed; reload' using errcode='40001';end if;
 if k='quotation' and old.status='accepted' then raise exception 'Accepted quotation is immutable; create a new quotation for revised work' using errcode='22023';end if;
 if k='job' then
 if c is distinct from old.customer_id or i is distinct from old.instrument_id then raise exception 'Job associations are fixed; cancel and create corrected job' using errcode='22023';end if;
 if old.status in ('completed','cancelled') and (p_action<>'correct' or length(trim(p_reason))<5 or s<>old.status) then raise exception 'Closed job corrections require reason and retained status' using errcode='22023';end if;
 if exists(select from jsonb_array_elements(old.data->'time') t where not exists(select from jsonb_array_elements(d->'time') u where u=t)) and length(trim(p_reason))<5 then raise exception 'Time corrections require a reason' using errcode='22023';end if;
 if old.source_id is not null and (d->'labour_pence' is distinct from old.data->'labour_pence' or d->'estimated_minutes' is distinct from old.data->'estimated_minutes' or d->'scope' is distinct from old.data->'scope') then raise exception 'Agreed quotation scope and estimate are immutable; record additional work separately' using errcode='22023';end if;
 end if;
 if k='instrument' and c is distinct from old.customer_id and exists(select from workshop114b.record where instrument_id=old.id) then raise exception 'Instrument customer is fixed after linked work; record transfer in notes' using errcode='22023';end if;
 else
 if p_revision<>0 or p_action='correct' then raise exception 'Record changed; reload' using errcode='40001';end if;
 end if;
 perform workshop114b.validate(k,s,d,c,i);
 if old.id is null then insert into workshop114b.record(id,kind,status,customer_id,instrument_id,data) values(p_id,k,s,c,i,d) returning * into r;
 else update workshop114b.record set status=s,data=d,customer_id=c,instrument_id=i,revision=revision+1,updated_at=now() where id=p_id returning * into r;end if;
 end if;
 insert into workshop114b.audit(request_id,actor,action,record_id,input,before_state,after_state,reason) values(p_request_id,actor,p_action,r.id,inp,case when old.id is null then null else to_jsonb(old) end,to_jsonb(r),p_reason);
 return to_jsonb(r);
end $$;
-- Only the existing rate-limited contact handler may capture a reserved service enquiry.
create function public.workshop114b_capture(p_submission_id uuid,p_name text,p_email text,p_message text) returns boolean language plpgsql volatile security definer set search_path='' as $$
declare r workshop114b.record;d jsonb;
begin
 if p_submission_id is null or p_name is null or length(p_name) not between 2 and 100 or p_email is null or length(p_email)>254 or p_message is null or length(p_message)>5000 or p_message not like 'THE WORKSHOP — SERVICE ENQUIRY%' then raise exception 'Invalid workshop enquiry' using errcode='22023';end if;
 if not exists(select from public.contact_enquiry_attempts where submission_id=p_submission_id and outcome<>'rate_limited') then raise exception 'Reserved contact submission required' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(114114,2);
 if exists(select from workshop114b.record where submission_id=p_submission_id) then return true;end if;
 d:=jsonb_build_object('name',p_name,'email',p_email,'phone','','message',p_message,'communications','','notes','');
 insert into workshop114b.record(id,kind,status,submission_id,data) values(gen_random_uuid(),'enquiry','new',p_submission_id,d) returning * into r;
 insert into workshop114b.audit(request_id,actor,action,record_id,input,after_state) values(gen_random_uuid(),null,'public_services_capture',r.id,jsonb_build_object('submission_id',p_submission_id),to_jsonb(r));
 return true;
end $$;
revoke all on all functions in schema workshop114b from public,anon,authenticated,service_role;
revoke all on function public.workshop114b_read(text,uuid,integer,text),public.workshop114b_write(uuid,integer,text,jsonb,uuid,text),public.workshop114b_capture(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.workshop114b_read(text,uuid,integer,text),public.workshop114b_write(uuid,integer,text,jsonb,uuid,text) to authenticated;
grant execute on function public.workshop114b_capture(uuid,text,text,text) to service_role;
insert into workshop114b.record(id,kind,status,data) values
('114b0000-0000-4000-8000-000000000001','template','active','{"name":"Standard setup","tasks":["Initial inspection","Neck relief","String action","Nut condition","Intonation","Pickup height where applicable","Functional inspection"]}'),
('114b0000-0000-4000-8000-000000000002','template','active','{"name":"Fret inspection and polishing","tasks":["Initial fret inspection","Fret polishing","Final inspection"]}'),
('114b0000-0000-4000-8000-000000000003','template','active','{"name":"Fret level and crown","tasks":["Initial fret inspection","Fret levelling","Crowning","Fret polishing","Final inspection"]}'),
('114b0000-0000-4000-8000-000000000004','template','active','{"name":"Electronics","tasks":["Initial circuit inspection","Confirm approved wiring configuration","Component installation","Solder joint inspection","Continuity and grounding checks","Control operation","Output verification","Functional testing"]}');
notify pgrst,'reload schema';
commit;
