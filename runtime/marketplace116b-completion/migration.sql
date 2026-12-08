begin;
set local lock_timeout='3s';
create table marketplace116a.commercial_tickets (
 id uuid primary key,actor uuid not null,subject text not null,provider_ref text not null,
 proof jsonb,created_at timestamptz not null default now(),receipt jsonb,stock_decision text
);
create index marketplace116a_commercial_expiry on marketplace116a.commercial_tickets(created_at) where proof is not null;
alter table marketplace116a.commercial_tickets enable row level security;
revoke all on marketplace116a.commercial_tickets from public,anon,authenticated,service_role;

create function marketplace116a.create_commercial_order(p_request jsonb,p_proof jsonb,p_stock text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=auth.uid(); existing public.orders%rowtype; saved public.orders%rowtype;
 historic boolean:=p_proof->>'mode'='historical'; line_total bigint; refund_minor bigint;
 request_uuid uuid; request_hash_value text; channel text; external_ref text; sale_date date;
 customer_name text; notes text; postage bigint; subtotal bigint:=0;
 input_item jsonb; stored_items jsonb:='[]'::jsonb; parts jsonb; requirements jsonb;
 component public.components%rowtype; assembly public.assemblies%rowtype;
 product_id text; item_type text; item_quantity int; unit_price bigint; product_name text; product_sku text; snapshot jsonb;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 if p_request is null or jsonb_typeof(p_request)<>'object' or length(p_request::text)>30000
  or jsonb_typeof(p_request->'items') is distinct from 'array'
  or jsonb_array_length(p_request->'items') not between 1 and 10 then
  raise exception 'Add between 1 and 10 existing products' using errcode='22023';
 end if;
 if coalesce(p_request->>'requestId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Invalid external order request identifier' using errcode='22023';
 end if;
 request_uuid:=(p_request->>'requestId')::uuid;
 channel:=p_request->>'channel';external_ref:=btrim(p_request->>'externalReference');
 if channel is null or channel not in ('EBAY','DIRECT','OTHER') or coalesce(length(external_ref),0) not between 1 and 150 then
  raise exception 'Choose an external sales channel and enter its order reference' using errcode='22023';
 end if;
 if coalesce(p_request->>'orderDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
  raise exception 'Enter the order date' using errcode='22023';
 end if;
 sale_date:=(p_request->>'orderDate')::date;
 if sale_date not between date '1900-01-01' and date '2100-12-31' then raise exception 'Invalid order date' using errcode='22023';end if;
 customer_name:=btrim(p_request->>'customerName');notes:=coalesce(btrim(p_request->>'notes'),'');
 if coalesce(length(customer_name),0) not between 1 and 150 or length(notes)>2000
  or coalesce(p_request->>'postagePence','') !~ '^[0-9]{1,10}$' then
  raise exception 'Enter the customer name and valid postage in pence' using errcode='22023';
 end if;
 postage:=(p_request->>'postagePence')::bigint;
 if postage>1000000000 then raise exception 'Postage exceeds the supported range' using errcode='22023';end if;
 request_hash_value:=md5(jsonb_build_object('order',p_request-'requestId','stock',p_stock)::text);
 -- Serialize both retry identities before any catalogue reads or stock movements.
 perform pg_advisory_xact_lock(hashtextextended('external-request:'||request_uuid::text,0));
 perform pg_advisory_xact_lock(hashtextextended('external-sale:'||channel||':'||lower(external_ref),0));
 select * into existing from public.orders where request_id=request_uuid;
 if found then
  if existing.sales_channel<>channel or existing.external_reference_key<>lower(external_ref) or existing.request_hash<>request_hash_value then
   raise exception 'Order request identifier already used with different details' using errcode='23505';
  end if;
  return jsonb_build_object('id',existing.id,'reference',existing.reference,'duplicate',true);
 end if;
 select * into existing from public.orders where sales_channel=channel and external_reference_key=lower(external_ref);
 if found then raise exception 'An order already exists for this sales channel and external reference: %',existing.reference using errcode='23505';end if;
 for input_item in select value from jsonb_array_elements(p_request->'items') loop
  item_type:=input_item->>'type';product_id:=input_item->>'productId';
  if item_type is null or item_type not in ('component','assembly') or coalesce(length(product_id),0) not between 1 and 120
   or coalesce(input_item->>'quantity','') !~ '^[1-9][0-9]?$'
   or coalesce(input_item->>'unitPricePence','') !~ '^[0-9]{1,10}$' then
   raise exception 'Choose an existing product, quantity 1–99 and a valid agreed unit price' using errcode='22023';
  end if;
  item_quantity:=(input_item->>'quantity')::int;unit_price:=(input_item->>'unitPricePence')::bigint;
  line_total:=(input_item->>'lineTotal')::bigint;
  if line_total<0 or unit_price*item_quantity-line_total not between 0 and item_quantity-1 then
   raise exception 'Verified eBay line totals required' using errcode='22023';end if;
  if unit_price>1000000000 then raise exception 'Unit price exceeds the supported range' using errcode='22023';end if;
  if item_type='component' then
   select * into component from public.components where id=product_id and active and (individually or
   marketplace116a.alpha_allowed(product_id,channel,external_ref,actor,request_uuid)) for share;
   if not found then raise exception 'Selected product is unavailable' using errcode='22023';end if;
   product_name:=coalesce(nullif(component.product_content->>'title',''),component.name);product_sku:=component.sku;
   snapshot:=jsonb_build_object('componentId',component.id,'sku',component.sku,'name',product_name,
    'manufacturer',component.manufacturer,'specification',component.specs,'description',component.description);
  else
   select * into assembly from public.assemblies where id=product_id and active for share;
   if not found then raise exception 'Selected assembly is unavailable' using errcode='22023';end if;
   -- Fixed BOM only: customer-configured kits are never inferred from a default.
   if assembly.kind='wiring-kit' then raise exception 'Configured wiring kits require their saved configuration and are not supported by manual External Orders V1' using errcode='22023';end if;
   perform 1 from public.assembly_bom where assembly_id=product_id order by component_id for share;
   perform 1 from public.components c join public.assembly_bom b on b.component_id=c.id where b.assembly_id=product_id order by c.id for share of c;
   if not exists(select 1 from public.assembly_bom where assembly_id=product_id)
    or exists(select 1 from public.assembly_bom b join public.components c on c.id=b.component_id where b.assembly_id=product_id and not c.active) then
    raise exception 'Assembly has no available fixed BOM' using errcode='22023';end if;
   select jsonb_agg(jsonb_build_object('componentId',b.component_id,'quantity',b.quantity) order by b.component_id),
    jsonb_agg(jsonb_build_object('componentId',b.component_id,'sku',c.sku,'name',c.name,'quantity',b.quantity) order by b.component_id)
    into requirements,parts from public.assembly_bom b join public.components c on c.id=b.component_id where b.assembly_id=product_id;
   product_name:=assembly.name;product_sku:=assembly.sku;
   snapshot:=jsonb_build_object('assemblyId',assembly.id,'sku',assembly.sku,'name',assembly.name,'stockRequirements',requirements,'components',parts);
  end if;
  subtotal:=subtotal+line_total;
  stored_items:=stored_items||jsonb_build_array(jsonb_build_object('type',item_type,'productId',product_id,'sku',product_sku,
   'name',product_name,'quantity',item_quantity,'unitPrice',unit_price,'lineTotal',line_total,'currency','GBP','snapshot',snapshot));
 end loop;
 if subtotal+postage>1000000000 then raise exception 'Order total exceeds the supported range' using errcode='22023';end if;
 refund_minor:=coalesce((p_proof->>'refund')::bigint,0);
 if channel<>'EBAY' or subtotal+postage<>(p_proof->>'total')::bigint or refund_minor not between 0 and subtotal+postage or
    p_stock not in ('deduct','accounted') or (not historic and p_stock <> 'deduct') then
  raise exception 'Order evidence or stock treatment changed' using errcode='22023';end if;
 insert into public.orders(request_id,request_hash,sales_channel,external_reference,order_date,internal_notes,
  subtotal_pence,delivery_pence,total_pence,customer,delivery,items,payment_status,paid_at,fulfillment_applied_at,
  confirmation_email_status,status_history,status,refunded_pence,dispatch_details)
 values(request_uuid,request_hash_value,channel,external_ref,sale_date,notes,subtotal,postage,subtotal+postage,
  jsonb_build_object('name',customer_name),case when historic then '{}'::jsonb else p_proof->'delivery' end,stored_items,
  case when refund_minor=0 then 'paid' when refund_minor=subtotal+postage then 'refunded' else 'partially_refunded' end,
  coalesce(nullif(p_proof->>'paidAt','')::timestamptz,case when not historic then now() end),case when not historic then now() end,'legacy',
  jsonb_build_array(jsonb_build_object('status',case when historic then 'completed' else 'pending' end,'at',now(),
    'source','marketplace','actor',actor,'stock',p_stock)),case when historic then 'completed' else 'pending' end,
  refund_minor,coalesce(p_proof->'dispatch','{}'::jsonb)) returning * into saved;
 if p_stock='deduct' then perform public.apply_order_inventory(stored_items);end if;
 return jsonb_build_object('id',saved.id,'reference',saved.reference,'duplicate',false);
end;
$function$;
revoke all on function marketplace116a.create_commercial_order(jsonb,jsonb,text) from public,anon,authenticated,service_role;

create function public.marketplace116b_stage_commercial(p_actor uuid,p_id uuid,p_subject text,p_proof jsonb)
returns boolean language plpgsql security definer set search_path='' set statement_timeout='5s' as $stage$
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor) or not exists(
  select 1 from marketplace116.connection where env='production' and subject=p_subject and expires_at>now()
 ) then raise exception 'Verified seller and Admin required' using errcode='42501';end if;
 if p_proof is null or p_id is null or octet_length(p_proof::text)>50000 or
    coalesce(p_proof#>>'{order,externalReference}','') !~ '^[A-Za-z0-9!_-]{1,80}$' or
    p_proof->>'mode' not in ('historical','new') then raise exception 'Invalid exact order evidence' using errcode='22023';end if;
 delete from marketplace116a.commercial_tickets where created_at<now()-interval '15 minutes' and receipt is null;
 insert into marketplace116a.commercial_tickets(id,actor,subject,provider_ref,proof)
 values(p_id,p_actor,p_subject,p_proof#>>'{order,externalReference}',p_proof);
 return true;
end $stage$;
revoke all on function public.marketplace116b_stage_commercial(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_stage_commercial(uuid,uuid,text,jsonb) to service_role;

create function public.marketplace116b_commit_commercial(p_id uuid,p_stock text)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='12s' as $commit$
declare v_actor uuid:=auth.uid(); t marketplace116a.commercial_tickets%rowtype; o public.orders%rowtype;
 result jsonb; proof jsonb; doc jsonb; costs jsonb; lines jsonb; keyset text[];
begin
 if v_actor is null or not exists(select 1 from public.admin_members where user_id=v_actor) then
  raise exception 'Admin required' using errcode='42501';end if;
 select * into t from marketplace116a.commercial_tickets where id=p_id and commercial_tickets.actor=v_actor for update;
 if not found or not exists(select 1 from marketplace116.connection where env='production' and subject=t.subject and expires_at>now()) then
  raise exception 'Verified seller and original review required' using errcode='42501';end if;
 if t.receipt is not null then
  if t.stock_decision is distinct from p_stock then raise exception 'The original import stock decision already applied' using errcode='22023';end if;
  return t.receipt;
 end if;
 if t.created_at<now()-interval '15 minutes' or p_stock not in ('accounted','deduct') then
  raise exception 'Refresh the review and confirm the stock treatment' using errcode='22023';end if;
 proof:=t.proof;
 perform pg_advisory_xact_lock(hashtextextended('marketplace116b:external-identity',0));
 perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(t.provider_ref),0));
 if coalesce(proof->>'legacy','')<>'' and lower(proof->>'legacy')<>lower(t.provider_ref) then
  perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(proof->>'legacy'),0));
 end if;
 select o2.* into o from public.orders o2
 where o2.sales_channel='EBAY' and (o2.external_reference_key in (lower(t.provider_ref),lower(proof->>'legacy')) or exists(
  select 1 from marketplace116.link l where l.env='production' and l.subject=t.subject and l.ref=t.provider_ref and l.order_id=o2.id
 )) limit 1;
 if found then
  result:=jsonb_build_object('id',o.id,'reference',o.reference,'duplicate',true);
 else
  keyset:=array(select value from jsonb_array_elements_text(proof->'keys') where value~'^[a-f0-9]{64}$');
  lock table marketplace116a.privacy_events in share row exclusive mode;
  if exists(select 1 from marketplace116a.privacy_events e where e.identity_keys && keyset) then
   raise exception 'Review the account privacy case before importing this order' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(proof->'lines') x where x#>>'{mapping,allocation}'='marketplace-only') then
   if exists(select 1 from jsonb_array_elements(proof->'lines') x where x#>>'{mapping,allocation}'='marketplace-only' and
       (x->>'listing'<>'128091459184' or upper(x->>'sku')<>'AI-POT-ALPHA-A500K-MINI-S01' or x#>>'{mapping,id}'<>'AI-Pot-SS-AlphaMini-A500K')) then
    raise exception 'Verified Alpha mini listing required' using errcode='22023';end if;
   insert into marketplace116a.alpha_context(transaction_id,actor,external_ref,request_id)
    values(pg_current_xact_id(),v_actor,t.provider_ref,(proof#>>'{order,requestId}')::uuid);
  end if;
  result:=marketplace116a.create_commercial_order(proof->'order',proof,p_stock);
  select * into o from public.orders where id=(result->>'id')::uuid;
  if result->>'duplicate'='false' then
   insert into marketplace116.link values('production',t.subject,t.provider_ref,o.id,proof->'lines');
   insert into marketplace116a.buyer_links(order_id,identity_key)
    select o.id,k from unnest(keyset) k on conflict do nothing;
   doc:=proof->'document';
   costs:=case when proof->>'mode'='new' then ironclad69.average_order_lines(o.items,pg_current_xact_id(),false)
        else ironclad69.average_order_lines(o.items,null,true) end;
   select jsonb_agg(l.value||jsonb_build_object('label',i.value->>'name')||
    case when c.value is null then '{}'::jsonb else jsonb_build_object('unitCostMicro',(c.value->>'unit_micro')::numeric,
     'costState',case when proof->>'mode'='new' then 'confirmed' else 'estimated' end,
     'costSource',case when proof->>'mode'='new' then 'IRONCLAD recorded order acquisition snapshot'
     else 'IRONCLAD current weighted average estimate, not sale-time evidence' end) end order by l.ordinality)
    into lines from jsonb_array_elements(doc->'lines') with ordinality l
      join jsonb_array_elements(o.items) with ordinality i on i.ordinality=l.ordinality
      left join lateral (select value from jsonb_array_elements(costs) where (value->>'line_index')::int=l.ordinality-1
       and value->>'component_id'=i.value->>'productId' limit 1)c on true;
   doc:=jsonb_set(doc,'{lines}',lines);
   perform public.command63_financial_save(o.id,0,public.command63_finance_basis(o),p_id,doc);
   insert into marketplace116.activity(actor,env,action,data) values(v_actor,'production','manual-commercial-order-import',
    jsonb_build_object('orderId',o.id,'source',t.provider_ref,'mode',proof->>'mode','stock',p_stock));
  end if;
  delete from marketplace116a.alpha_context where transaction_id=pg_current_xact_id();
 end if;
 update marketplace116a.commercial_tickets set proof=null,receipt=result,stock_decision=p_stock where id=p_id;
 return result;
end $commit$;
revoke all on function public.marketplace116b_commit_commercial(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_commit_commercial(uuid,text) to authenticated;
create function public.marketplace116b_progress(p_actor uuid,p_run uuid)
returns jsonb language sql stable security definer set search_path='' set statement_timeout='5s' as $progress$
 select public.marketplace116b_manual_sync(p_actor,'progress',p_run,null,'{}')||
  jsonb_build_object('observed',(select count(*) from marketplace116a.manual_sync_orders t where t.run_id=p_run and t.provider is not null),
   'financeThrough',j.finance_next,'financeStarted',j.finance_from,
   'phase',case when j.finished_at is not null then 'Complete'
    when exists(select 1 from marketplace116a.manual_sync_orders t where t.run_id=p_run and t.provider is null) then 'Checking eBay orders'
    when j.finance_next is null or j.finance_next<j.started_at then 'Checking signed Finance evidence'
    else 'Applying verified changes' end)
 from marketplace116a.manual_sync_runs j where j.id=p_run and j.actor=p_actor
 $progress$;
revoke all on function public.marketplace116b_progress(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_progress(uuid,uuid) to service_role;

create function public.marketplace116b_apply_fulfilment(p_run uuid,p_order uuid)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='5s' as $fulfil$
declare v_actor uuid:=auth.uid();p jsonb; t marketplace116a.manual_sync_orders%rowtype; o public.orders%rowtype; s text; d jsonb;
begin
 if v_actor is null or not exists(select 1 from public.admin_members where user_id=v_actor) then
  raise exception 'Admin required' using errcode='42501';end if;
 select t2.* into t from marketplace116a.manual_sync_orders t2
  join marketplace116a.manual_sync_runs w on w.id=t2.run_id
  join marketplace116.connection c on c.env='production' and c.subject=w.subject and c.expires_at>now()
  where t2.run_id=p_run and t2.order_id=p_order and w.actor=v_actor and w.started_at>now()-interval '2 hours' and t2.finished_at is null;
 if not found then return '{}'::jsonb;end if;
 select * into o from public.orders where id=p_order and sales_channel='EBAY' and external_reference=t.external_ref for update;
 p:=t.provider;
 if not found or not (p?'ref') or p->>'cancellation' is distinct from 'NONE_REQUESTED' or p->>'fulfilment' is distinct from 'FULFILLED' or
  o.status='cancelled' or p->>'payment' not in ('PAID','PARTIALLY_REFUNDED','FULLY_REFUNDED') then
  return '{}'::jsonb;end if;
 if (p->>'buyerTotal')::bigint is distinct from o.total_pence or (p->>'customerPostage')::bigint is distinct from o.delivery_pence then
  return '{}'::jsonb;end if;
 s:=o.status;d:=o.dispatch_details;
 if s in ('pending','ready_to_dispatch','in_production') then
  if exists(select 1 from quartermaster79.packing k where k.order_id=o.id and k.state<>'packed') then
   return jsonb_build_object('conflict','Review active workshop packing before applying eBay fulfilment.');
  end if;
  s:='dispatched';
 end if;
 if d='{}'::jsonb and jsonb_array_length(coalesce(p->'tracking','[]'))=1 and coalesce(p#>>'{tracking,0,tracking}','')<>'' then
  d:=jsonb_build_object('tracking_reference',p#>>'{tracking,0,tracking}','carrier',p#>>'{tracking,0,carrier}');
 elsif d?'tracking_reference' and coalesce(p#>>'{tracking,0,tracking}','')<>'' and
    d->>'tracking_reference' is distinct from p#>>'{tracking,0,tracking}' then
  return jsonb_build_object('conflict','eBay tracking differs from the existing dispatch record.');
 end if;
 if s=o.status and d=o.dispatch_details then return '{}'::jsonb;end if;
 update public.orders set status=s,dispatch_details=d,updated_at=now(),
  status_history=status_history||jsonb_build_array(jsonb_build_object('type','marketplace_fulfilment','actor',v_actor,'at',now(),
   'status',s,'source','verified eBay','previousStatus',o.status,'trackingRecorded',d<>o.dispatch_details)) where id=o.id;
 return jsonb_build_object('status',s<>o.status,'tracking',d<>o.dispatch_details);
end $fulfil$;
revoke all on function public.marketplace116b_apply_fulfilment(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_apply_fulfilment(uuid,uuid) to authenticated;

create function public.marketplace116b_finance_refs(p_actor uuid,p_run uuid)
returns jsonb language sql stable security definer set search_path='' as $refs$
 select coalesce(jsonb_agg(jsonb_build_object('ref',t.provider->>'ref','lines',
  (select coalesce(jsonb_agg(x->>'id'),'[]') from jsonb_array_elements(coalesce(t.provider->'lines','[]')) x where x->>'id' is not null))),'[]')
 from marketplace116a.manual_sync_orders t join marketplace116a.manual_sync_runs w on w.id=t.run_id
 where w.id=p_run and w.actor=p_actor and t.provider?'ref'
 $refs$;
revoke all on function public.marketplace116b_finance_refs(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_finance_refs(uuid,uuid) to service_role;

create function public.marketplace116b_discard_commercial(p_actor uuid,p_id uuid)
returns void language sql security definer set search_path='' as $discard$
 delete from marketplace116a.commercial_tickets t where t.actor=p_actor and t.id=p_id and t.receipt is null
 $discard$;
revoke all on function public.marketplace116b_discard_commercial(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_discard_commercial(uuid,uuid) to service_role;
commit;
