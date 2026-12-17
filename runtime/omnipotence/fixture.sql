-- Isolated, disposable PostgreSQL only. Nothing in this file is migrated.
create role anon; create role authenticated;
create schema marketplace116; create schema marketplace116a; create schema watchtower_b; create schema eclipse_finance;
create schema coronation122b; create schema dominion79; create schema ironclad69;
create table public.orders(id uuid primary key default gen_random_uuid(),reference text,external_reference text,paid_at timestamptz,items jsonb,currency text,subtotal_pence bigint,delivery_pence bigint,total_pence bigint,sales_channel text,payment_status text,refunded_pence bigint,latest_refund_at timestamptz,status text,updated_at timestamptz,stripe_payment_intent_id text);
create table order_financial_records(order_id uuid primary key,revision bigint,document jsonb,order_basis_hash text,updated_by uuid,updated_at timestamptz);
create table order_financial_revisions(order_id uuid,revision bigint,actor_id uuid,request_id uuid,before_document jsonb,after_document jsonb,order_basis_hash text);
create table order_financial_requests(actor_id uuid,request_id uuid,order_id uuid,payload_hash text,result jsonb,primary key(actor_id,request_id));
create table marketplace116.connection(env text,subject text,expires_at timestamptz);
create table marketplace116.link(env text,ref text,subject text,order_id uuid);
create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
create table marketplace116a.manual_sync_runs(id int,subject text,started_at timestamptz,finished_at timestamptz,finance_next timestamptz,finance_gaps text[]);
create table marketplace116a.manual_sync_orders(run_id int,provider jsonb,order_id uuid,external_ref text,finished_at timestamptz);
create table marketplace116a.manual_sync_evidence(run_id int,provider_ref text,tx_id text,evidence jsonb);
create table marketplace116a.order_archive(order_id uuid);
create table watchtower_b.test_orders(order_id uuid);
create table marketplace116a.privacy_events(matched_orders uuid[]);
create table marketplace116a.buyer_links(dummy int);
create table marketplace116a.provider_intent(id uuid);
create function marketplace116a.privacy_order_clear(uuid) returns boolean language sql as 'select true';
create function command63_finance_actor() returns uuid language sql as 'select md5(''fixture'')::uuid';
create function eclipse_finance.check_recorded_costs(uuid,jsonb) returns void language plpgsql as 'begin return;end';
create function command63_finance_validate(jsonb,jsonb,text) returns void language plpgsql as 'begin return;end';
create table public.components(id text primary key,name text,sku text,active boolean,individually boolean,sale_price bigint);
create table public.assemblies(id text primary key,sku text unique,name text,category text,kind text,active boolean,updated_at timestamptz);
create table public.assembly_bom(assembly_id text,component_id text,quantity bigint,position integer,primary key(assembly_id,position));
create table public.inventory(component_id text primary key,quantity bigint,updated_at timestamptz default now());
create table marketplace116.mapping(env text,subject text,listing text,sku text,kind text,target text,active boolean,revision bigint);
create table marketplace116.catalogue(listing text,sku text,alias text,variation text,target text,units integer,issue text);
create table coronation122b.rules(id uuid primary key,revision int,kind text,state text,name text,description text,starts_at timestamptz,ends_at timestamptz,code text,priority integer,data jsonb);
create table coronation122b.rule_versions(id uuid,revision int,actor uuid,body jsonb);
create function coronation122b.admin_actor() returns uuid language sql as 'select public.command63_finance_actor()';
create function dominion79.unavailable(text) returns bigint language sql as 'select 0::bigint';
create function ironclad69.nexus_stock(text) returns jsonb language sql as $$select jsonb_build_object('reservationIntegrity','consistent','balanceDelta',0,'available',quantity) from public.inventory where component_id=$1$$;
create function marketplace116a.autonomy_stock_readiness(timestamptz) returns table(listing text,sku text,available_units bigint,blockers text[]) language sql as $$select c.listing,c.sku,i.quantity,array[]::text[] from marketplace116.catalogue c join public.inventory i on i.component_id=c.target$$;
-- Existing production contracts, including receipt validation.
CREATE OR REPLACE FUNCTION public.command63_finance_basis(p_order orders)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
 select encode(sha256(convert_to(jsonb_build_object('items',p_order.items,'currency',p_order.currency,'subtotal',p_order.subtotal_pence,'delivery',p_order.delivery_pence,'total',p_order.total_pence,'channel',p_order.sales_channel,'payment',p_order.payment_status,'refund',p_order.refunded_pence,'refund_at',p_order.latest_refund_at)::text,'UTF8')),'hex');
$function$
;
CREATE OR REPLACE FUNCTION public.command63_financial_save(p_order_id uuid, p_expected_revision bigint, p_order_basis_hash text, p_request_id uuid, p_document jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET lock_timeout TO '1s'
 SET statement_timeout TO '5s'
AS $function$
declare actor uuid:=public.command63_finance_actor();o public.orders%rowtype;f public.order_financial_records%rowtype;r public.order_financial_requests%rowtype;digest text;basis text;v_result jsonb;prior jsonb;inserted integer;next_revision bigint;
begin
 if p_request_id is null or p_order_id is null or p_expected_revision is null or p_expected_revision not between 0 and 999999999 or p_order_basis_hash is null or p_order_basis_hash!~'^[a-f0-9]{64}$' or p_document is null or octet_length(convert_to(p_document::text,'UTF8'))>32768 then raise exception 'Invalid financial mutation identity or bounds' using errcode='22023';end if;
 digest:=encode(sha256(convert_to(jsonb_build_object('order',p_order_id,'expectedRevision',p_expected_revision,'orderBasis',p_order_basis_hash,'document',p_document)::text,'UTF8')),'hex');
 insert into public.order_financial_requests(actor_id,request_id,order_id,payload_hash) values(actor,p_request_id,p_order_id,digest) on conflict(actor_id,request_id) do nothing;get diagnostics inserted=row_count;
 if inserted=0 then
  select * into r from public.order_financial_requests where actor_id=actor and request_id=p_request_id for update;
  if r.payload_hash is distinct from digest or r.order_id is distinct from p_order_id then raise exception 'Financial request identity was reused with different inputs' using errcode='22023';end if;
  if r.result is null then raise exception 'Financial request outcome is unresolved' using errcode='PT409';end if;
  return r.result||jsonb_build_object('idempotent',true);
 end if;
 select * into o from public.orders where id=p_order_id for share;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';end if;
 perform eclipse_finance.check_recorded_costs(p_order_id,p_document);perform public.command63_finance_validate(p_document,o.items,o.currency);basis:=public.command63_finance_basis(o);
 select * into f from public.order_financial_records where order_id=p_order_id for update;
 if basis<>p_order_basis_hash then v_result:=jsonb_build_object('version',1,'outcome','order-conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.revision<>p_expected_revision or f.order_id is null and p_expected_revision<>0 then v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.document=p_document and f.order_basis_hash=basis then v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',true,'orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',f.document);
 else
  if f.order_id is null then
   insert into public.order_financial_records(order_id,revision,document,order_basis_hash,updated_by) values(p_order_id,1,p_document,basis,actor) on conflict(order_id) do nothing returning * into f;get diagnostics inserted=row_count;
   if inserted=0 then select * into f from public.order_financial_records where order_id=p_order_id for update;v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis);else next_revision:=1;prior:=null;end if;
  else
   prior:=f.document;next_revision:=f.revision+1;
   update public.order_financial_records set revision=next_revision,document=p_document,order_basis_hash=basis,updated_at=clock_timestamp(),updated_by=actor where order_id=p_order_id and revision=p_expected_revision returning * into f;
   if not found then raise exception 'Financial revision changed' using errcode='PT409';end if;
  end if;
  if v_result is null then
   insert into public.order_financial_revisions(order_id,revision,actor_id,request_id,before_document,after_document,order_basis_hash) values(p_order_id,next_revision,actor,p_request_id,prior,p_document,basis);
   v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',false,'orderId',p_order_id,'requestId',p_request_id,'revision',next_revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',p_document);
  end if;
 end if;
 update public.order_financial_requests set result=v_result||jsonb_build_object('idempotent',false) where actor_id=actor and request_id=p_request_id;
 return v_result||jsonb_build_object('idempotent',false);
end;$function$

;
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_verify_save(p_order uuid, old_revision bigint, request_id uuid, basis text, doc jsonb, receipt jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if receipt->>'outcome' is distinct from 'committed' or receipt->>'orderId' is distinct from p_order::text
  or receipt->>'requestId' is distinct from request_id::text or receipt->>'revision' is distinct from (old_revision+1)::text
  or receipt->>'orderBasisHash' is distinct from basis or receipt->'document' is distinct from doc
  or not exists(
   select from public.order_financial_records f
    join public.order_financial_revisions r on r.order_id=f.order_id and r.revision=f.revision
    join public.order_financial_requests q on q.actor_id=r.actor_id and q.request_id=r.request_id and q.order_id=f.order_id
    where f.order_id=p_order and f.revision=old_revision+1 and f.document=doc and f.order_basis_hash=basis
    and r.request_id=autonomy_verify_save.request_id and r.after_document=doc and r.order_basis_hash=basis
    and q.result->>'outcome'='committed' and q.result->'document'=doc)
 then raise exception 'Unverified financial receipt' using errcode='P7102'; end if;
end $function$

;
CREATE OR REPLACE FUNCTION coronation122b.require_int(p jsonb, low integer, high integer)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
 if jsonb_typeof(p) is distinct from 'number' or p::text !~ '^[0-9]{1,10}$'
 or p::text::bigint not between low and high then
  raise exception 'Invalid integer configuration' using errcode='22023';
 end if;
 return p::text::integer;
end $function$

;
CREATE OR REPLACE FUNCTION dominion79.requirements(items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare item jsonb; part jsonb; wanted jsonb:='{}'; component text; q bigint; n bigint; k text;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then raise exception 'Invalid saved BOM'; end if;
 for item in select value from jsonb_array_elements(items) loop
  if jsonb_typeof(item->'quantity') is distinct from 'number' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,3}$' then raise exception 'Invalid saved quantity'; end if;
  q:=(item->>'quantity')::bigint;k:=item->>'type';
  if k='component' then
   component:=item->>'productId';if coalesce(component,'') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$' then raise exception 'Invalid component identity';end if;
   wanted:=jsonb_set(wanted,array[component],to_jsonb(coalesce((wanted->>component)::bigint,0)+q));
  elsif k in ('kit','assembly') then
   if jsonb_typeof(item#>'{snapshot,stockRequirements}') is distinct from 'array' or jsonb_array_length(item#>'{snapshot,stockRequirements}') not between 1 and 100 then raise exception 'Invalid saved kit BOM';end if;
   for part in select value from jsonb_array_elements(item#>'{snapshot,stockRequirements}') loop
    component:=part->>'componentId';
    if coalesce(component,'') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$' or jsonb_typeof(part->'quantity') is distinct from 'number' or coalesce(part->>'quantity','') !~ '^[1-9][0-9]{0,3}$' then raise exception 'Invalid saved component requirement'; end if;
    n:=(part->>'quantity')::bigint*q;
    wanted:=jsonb_set(wanted,array[component],to_jsonb(coalesce((wanted->>component)::bigint,0)+n));
   end loop;
  else raise exception 'Unsupported saved order item';end if;
 end loop;
 if (select count(*) from jsonb_object_keys(wanted))>100 or exists(select from jsonb_each_text(wanted) where value::bigint>10000) then raise exception 'Saved BOM exceeds limits';end if;
 return wanted;
end $function$

;
