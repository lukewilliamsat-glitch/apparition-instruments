begin;
set local lock_timeout='3s';
create schema marketplace116;
revoke all on schema marketplace116 from public,anon,authenticated,service_role;
create table marketplace116.connection(env text primary key, subject text not null, seller text not null, secret uuid not null, expires_at timestamptz not null);
create table marketplace116.consent(hash text primary key,actor uuid not null,env text not null,expires_at timestamptz not null);
create table marketplace116.catalogue(listing text not null,sku text not null,alias text,variation text,target text references public.components(id),units integer not null, issue text,primary key(listing,sku));
create table marketplace116.mapping(env text not null,subject text not null,listing text not null,sku text not null,kind text not null,target text not null,active boolean not null,revision integer not null default 1,primary key(env,subject,listing,sku));
create table marketplace116.activity(id bigint generated always as identity primary key,at timestamptz not null default now(),actor uuid not null,env text not null,action text not null,data jsonb not null);
create table marketplace116.sync_state(env text primary key,through_at timestamptz,last_success timestamptz,lease_until timestamptz);
create table marketplace116.link(env text not null,subject text not null,ref text not null,order_id uuid not null unique references public.orders(id),evidence jsonb not null,primary key(env,subject,ref));
create table marketplace116.observed_dispatch(env text not null,subject text not null,ref text not null,fulfilled boolean not null,primary key(env,subject,ref));
create table marketplace116.notification(order_id uuid primary key references public.orders(id),added_at timestamptz not null default now(),status text not null default 'channel-only' check(status in ('channel-only','deferred')),provider_ref text not null);
create table marketplace116.financial_evidence(
 env text not null,subject text not null,transaction_id text not null,source jsonb not null,observed_at timestamptz not null default now(),
 primary key(env,subject,transaction_id)
);
create table marketplace116.outbound(
 order_id uuid not null references public.orders(id), operation text not null, request_id uuid not null unique,
 state text not null default 'awaiting-activation', provider_receipt text, recorded_at timestamptz not null default now(),
 primary key(order_id,operation)
);
create table marketplace116.automation(operation text primary key,enabled boolean not null default false,minutes integer not null default 5 check(minutes between 5 and 60));
insert into marketplace116.automation(operation) values('Order retrieval'),('Order import'),('Financial reconciliation'),('Financial retrieval'),('Dispatch'),('Listing stock');
create table ironclad69.payment116(
 request_id uuid primary key,purchase_id uuid not null references ironclad69.purchase_orders(id),actor uuid not null,
 invoice bigint not null, paid bigint not null, treatment text not null,evidence text not null, invoice_lines jsonb not null,
 invoice_charges jsonb not null, at timestamptz not null default now()
);
do $$ declare rel record; begin
 for rel in select tablename from pg_tables where schemaname='marketplace116' loop
  execute format('alter table marketplace116.%I enable row level security',rel.tablename);
 end loop;
end $$;
alter table ironclad69.payment116 enable row level security;
revoke all on all tables in schema marketplace116 from public,anon,authenticated,service_role;
revoke all on ironclad69.payment116 from public,anon,authenticated,service_role;
insert into marketplace116.catalogue values
 ('128091459184','AI-POT-ALPHA-A500K-MINI-S01',null,null,'AI-Pot-SS-AlphaMini-A500K',1,'Mini stock is excluded from individual sale locally'),
 ('128091267122','AI-TB-PRS-180PF','AI-TB-PRS180pf','PRS Style - 180pF','bleed-prs',1,null),
 ('128091267122','AI-TB-CLASSIC-1NF','AI-TB-CL1nF','Classic - 1nF Film','bleed-cap',1,null),
 ('128091267122','AI-TB-DUNCAN-1NF-150K','AI-TB-D1nF150k','Duncan Style - 1nF + 150k','bleed-duncan',1,null),
 ('128091101385','AI-TB-PREMIUM-225P-1NF-150K',null,null,'bleed-premium',1,null),
 ('128121206162','AI-CAP-CDE-225P-223J-200V-S01',null,null,'cde-022',1,null),
 ('128121166125','AI-CAP-CDE-715P-223J-600V-S01',null,null,'cde-715p-600',1,null),
 ('128140826627','AI-CAP-CDE-225P-473J-S01','CDE-225P-473J-01',null,'cde-047',1,null),
 ('128216323533','AI-CAP-CDE-225P-473J-S01','CDE-225P-473J-01','Single Capacitor','cde-047',1,null),
 ('128216323533','AI-CAP-CDE-225P-473J-M02',null,'Precision Matched Pair (2pcs)','cde-047',2,'Requires an eligible measured matched set');
update public.components c set sku=r.sku
from (select distinct target,sku from marketplace116.catalogue where units=1) r
where r.target=c.id and c.sku<>r.sku;

create function public.marketplace116_server(p_actor uuid,p_env text,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare account marketplace116.connection%rowtype; saved jsonb; key_id uuid; local_id uuid; provider_ref text;
 mapping marketplace116.mapping%rowtype; observed boolean; current_form uuid;
begin
 if p_env not in ('sandbox','production') or not exists(select 1 from public.admin_members where user_id=p_actor)
    or octet_length(p_data::text)>100000 then raise exception 'Admin required' using errcode='42501';end if;
 select * into account from marketplace116.connection where env=p_env;
 case p_action
 when 'connection' then
  return jsonb_build_object('subject',account.subject,'seller',account.seller,'expiresAt',account.expires_at);
 when 'token' then
  if account.expires_at>now() then return (select to_jsonb(decrypted_secret) from vault.decrypted_secrets where id=account.secret);end if;
  return null;
 when 'consentStart' then
  delete from marketplace116.consent where expires_at<now() or (actor=p_actor and env=p_env);
  insert into marketplace116.consent values(p_data->>'hash',p_actor,p_env,now()+interval '10 minutes');
  return 'true';
 when 'consentTake' then
  delete from marketplace116.consent where actor=p_actor and env=p_env and hash=p_data->>'hash' and expires_at>now();
  return to_jsonb(found);
 when 'bind' then
  perform pg_advisory_xact_lock(hashtextextended('marketplace116-connect-'||p_env,0));
  select * into account from marketplace116.connection where env=p_env for update;
  if account.subject is not null and account.subject<>p_data->>'subject' then raise exception 'Seller identity changed' using errcode='42501';end if;
  key_id:=account.secret;
  if key_id is null then key_id:=vault.create_secret(p_data->>'refresh',null,'MARKETPLACE OAuth refresh');
  else perform vault.update_secret(key_id,p_data->>'refresh');end if;
  insert into marketplace116.connection values(p_env,p_data->>'subject',p_data->>'seller',key_id,(p_data->>'expiresAt')::timestamptz)
   on conflict(env) do update set seller=excluded.seller,expires_at=excluded.expires_at;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'seller-consent','{}');
  return 'true';
 when 'overview' then
  return jsonb_build_object('seller',account.seller,'expiresAt',account.expires_at,
    'catalogue',(select jsonb_agg(to_jsonb(t) order by t.listing,t.sku) from marketplace116.catalogue t),
    'mappings',(select coalesce(jsonb_agg(to_jsonb(t)-'subject'),'[]') from (select * from marketplace116.mapping where env=p_env and subject=account.subject limit 250)t),
    'automation',(select jsonb_agg(to_jsonb(t) order by operation) from marketplace116.automation t),
    'sync',(select to_jsonb(t)-'lease_until' from marketplace116.sync_state t where env=p_env),
    'activity',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select at,action,data from marketplace116.activity where env=p_env order by id desc limit 30)t),
    'notifications',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from
      (select n.*,o.reference from marketplace116.notification n join public.orders o on o.id=n.order_id
       where p_env='production' order by n.added_at desc limit 100)t));
 when 'locals' then
  if p_env<>'production' then return '[]';end if;
  return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
   select id,reference,external_reference,order_date,payment_status,status,total_pence,subtotal_pence,delivery_pence,refunded_pence
   from public.orders where sales_channel='EBAY' and (not(p_data?'refs') or external_reference_key in(select lower(value) from jsonb_array_elements_text(p_data->'refs')))
   order by order_date desc nulls last,id limit 250)t);
 when 'mapping' then
  if account.subject is null or coalesce(p_data->>'listing','')!~'^[0-9]{6,20}$' or
    length(coalesce(p_data->>'sku',''))>100 or jsonb_typeof(p_data->'active') is distinct from 'boolean'
    then raise exception 'Valid listing and seller required';end if;
  if not ((p_data->>'kind'='component' and exists(select 1 from public.components where id=p_data->>'target' and active and individually))
    or (p_data->>'kind'='assembly' and exists(select 1 from public.assemblies where id=p_data->>'target' and active and kind<>'wiring-kit')))
    then raise exception 'Choose an active eligible product';end if;
  if exists(select 1 from marketplace116.catalogue where listing=p_data->>'listing' and units>1
    and (coalesce(p_data->>'sku','')='' or lower(sku)=lower(p_data->>'sku'))) then raise exception 'Measured set required';end if;
  insert into marketplace116.mapping(env,subject,listing,sku,kind,target,active)
   values(p_env,account.subject,p_data->>'listing',lower(coalesce(p_data->>'sku','')),p_data->>'kind',p_data->>'target',(p_data->>'active')::boolean)
   on conflict(env,subject,listing,sku) do update set kind=excluded.kind,target=excluded.target,active=excluded.active,revision=marketplace116.mapping.revision+1
   where marketplace116.mapping.revision=(p_data->>'revision')::integer returning * into mapping;
  if mapping.target is null then raise exception 'Mapping changed, refresh first' using errcode='40001';end if;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'mapping',to_jsonb(mapping)-'subject');
  return to_jsonb(mapping)-'subject';
 when 'syncStart' then
  insert into marketplace116.sync_state(env,lease_until) values(p_env,now()+interval '90 seconds')
   on conflict(env) do update set lease_until=excluded.lease_until where coalesce(marketplace116.sync_state.lease_until,'-infinity')<now();
  return to_jsonb(found);
 when 'syncEnd' then
  update marketplace116.sync_state set lease_until=null,
   last_success=case when (p_data->>'ok')::boolean then now() else last_success end,
   through_at=case when (p_data->>'ok')::boolean then greatest(through_at,(p_data->>'through')::timestamptz) else through_at end
   where env=p_env;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'order-read',p_data);
  return 'true';
 when 'dispatchObserved' then
  if p_env<>'production' or account.subject is null then return 'false';end if;
  provider_ref:=p_data->>'ref';
  select id into local_id from public.orders where sales_channel='EBAY' and external_reference_key=lower(provider_ref);
  if local_id is null then return 'false';end if;
  perform pg_advisory_xact_lock(hashtextextended('marketplace116-dispatch:'||provider_ref,0));
  select fulfilled into observed from marketplace116.observed_dispatch t where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
  if p_data->'fulfilled'='true' and observed=false then
   insert into marketplace116.notification(order_id,provider_ref) values(local_id,provider_ref) on conflict do nothing;
   if found then
    update marketplace116.observed_dispatch t set fulfilled=true where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
    return 'true';
   end if;
  end if;
  insert into marketplace116.observed_dispatch values(p_env,account.subject,provider_ref,(p_data->>'fulfilled')::boolean)
    on conflict do nothing;
  return 'false';
 when 'defer' then
  update marketplace116.notification set status='deferred' where p_env='production' and order_id in
   (select value::uuid from jsonb_array_elements_text(p_data->'ids'));
  return 'true';
 when 'import' then
  if p_env<>'production' or account.subject is null or account.expires_at<=now()
    or p_data->>'subject' is distinct from account.subject then raise exception 'Verified production seller required' using errcode='42501';end if;
  provider_ref:=p_data#>>'{order,externalReference}';
  perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(provider_ref),0));
  select t.order_id into local_id from marketplace116.link t where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
  if local_id is null then
   select id into local_id from public.orders where sales_channel='EBAY' and external_reference_key=lower(p_data->>'legacy');
  end if;
  if local_id is not null then return (select jsonb_build_object('id',id,'reference',reference,'duplicate',true) from public.orders where id=local_id);end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  saved:=public.create_external_order(p_data->'order');local_id:=(saved->>'id')::uuid;
  if saved->'duplicate'='true' then return saved;end if;
  update public.orders set delivery=p_data->'delivery' where id=local_id;
  insert into marketplace116.link values(p_env,account.subject,provider_ref,local_id,p_data->'evidence');
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'order-import',saved);
  return saved;
 when 'financialStage' then
  if account.subject is null then raise exception 'Verified seller required';end if;
  if jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>400 then raise exception 'Invalid finance evidence';end if;
  insert into marketplace116.financial_evidence(env,subject,transaction_id,source)
   select p_env,account.subject,r->>'id',r from jsonb_array_elements(p_data->'rows') r
   on conflict(env,subject,transaction_id) do update set source=excluded.source,observed_at=now();
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'finances-read',jsonb_build_object('transactions',jsonb_array_length(p_data->'rows')));
  return 'true';
 when 'financeRecord' then
  if p_env<>'production' or account.subject is null then raise exception 'Verified production seller required';end if;
  local_id:=(p_data->>'id')::uuid;
  select external_reference into provider_ref from public.orders where id=local_id and sales_channel='EBAY';
  if provider_ref is null then raise exception 'Existing exact eBay order required';end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  return jsonb_build_object('book',public.command63_financial_read(local_id),'ref',provider_ref,'evidence',
   (select coalesce(jsonb_agg(source),'[]') from marketplace116.financial_evidence
      where env=p_env and subject=account.subject and source->>'ref'=provider_ref and observed_at>now()-interval '20 minutes'));
 when 'financeSave' then
  if p_env<>'production' or account.subject is null then raise exception 'Verified production seller required';end if;
  local_id:=(p_data->>'id')::uuid;
  if not exists(select 1 from public.orders where id=local_id and sales_channel='EBAY' and external_reference=p_data->>'ref') then
   raise exception 'Exact local eBay reference required';
  end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  saved:=public.command63_financial_save(local_id,(p_data->>'revision')::bigint,p_data->>'basis',(p_data->>'requestId')::uuid,p_data->'document');
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'finance-reconciliation',
   jsonb_build_object('orderId',local_id,'result',saved->>'outcome','revision',saved->'revision','fields',p_data->'fields'));
  return saved-'document';
 when 'review' then
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'review-decision',p_data);
  return 'true';
 else raise exception 'Unsupported action';
 end case;
end $$;
revoke all on function public.marketplace116_server(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116_server(uuid,text,text,jsonb) to service_role;

alter table ironclad69.purchase_lines alter column supplier_unit_minor drop not null;
do $patch$
declare src text; marker text:='price:=ironclad69.integer(x->''unitMinor'',0,100000000);';
begin
 src:=pg_get_functiondef('public.ironclad69_write(uuid,text,jsonb)'::regprocedure);
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>2 then raise exception 'Unexpected purchase contract';end if;
 execute replace(src,marker,$body$price:=case when currency_code<>'GBP' and coalesce(jsonb_typeof(x->'unitMinor'),'null')='null'
    then null else ironclad69.integer(x->'unitMinor',0,100000000) end;$body$);
end $patch$;
create function public.ironclad116_purchase(p_id uuid,p_action text,p_body jsonb,p_payment jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=ironclad69.actor(); prior ironclad69.payment116%rowtype;
 original jsonb:=p_body->'charges'; invoice bigint; paid bigint; delta bigint; method text; why text; result jsonb;
begin
 if p_action not in ('purchase','purchaseEdit','quickPurchase') or p_id is null then raise exception 'Purchase action required';end if;
 perform pg_advisory_xact_lock(hashtextextended('ironclad116-payment:'||p_id::text,0));
 select * into prior from ironclad69.payment116 where request_id=p_id;
 invoice:=(select sum((x->>'gbpMinor')::bigint) from jsonb_array_elements(p_body->'lines') x)
   +(select coalesce(sum(case when key='credit' then -(value::text)::bigint else (value::text)::bigint end),0) from jsonb_each(original));
 paid:=ironclad69.integer(p_payment->'paidMinor',0,1000000000);
 method:=p_payment->>'treatment';why:=ironclad69.clean(p_payment->>'evidence',3,300);
 if invoice is null or invoice<0 or coalesce(method,'') not in ('exchange','credit','adjustment') then raise exception 'Reconcile actual payment and evidence';end if;
 if prior.request_id is not null and (prior.actor<>actor or prior.invoice<>invoice or prior.paid<>paid or prior.treatment<>method
   or prior.evidence<>why or prior.invoice_charges is distinct from original or prior.invoice_lines is distinct from p_body->'lines')
  then raise exception 'Payment request changed' using errcode='23505';end if;
 delta:=paid-invoice;
 if method='credit' and delta>0 then raise exception 'A credit cannot increase payment';end if;
 if method='exchange' then p_body:=jsonb_set(p_body,'{method}','"value"'::jsonb);end if;
 if delta<0 then p_body:=jsonb_set(p_body,'{charges,credit}',to_jsonb(coalesce((original->>'credit')::bigint,0)-delta));
 elsif delta>0 then p_body:=jsonb_set(p_body,'{charges,extra}',to_jsonb(coalesce((original->>'extra')::bigint,0)+delta));end if;
 result:=public.ironclad69_write(p_id,p_action,p_body);
 insert into ironclad69.payment116 values(p_id,coalesce(result->>'purchaseId',result->>'id')::uuid,actor,
   invoice,paid,method,why,p_body->'lines',original,now()) on conflict(request_id) do nothing;
 return result;
end $$;
revoke all on function public.ironclad116_purchase(uuid,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.ironclad116_purchase(uuid,text,jsonb,jsonb) to authenticated;
commit;
