CREATE OR REPLACE FUNCTION public.command63_financial_evidence(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare
 actor uuid:=public.command63_finance_actor();
 o public.orders%rowtype;
 k quartermaster79.packing%rowtype;
 p quartermaster79.postage_evidence%rowtype;
 h quartermaster79.historical_packaging%rowtype;
 result jsonb; acquisition_rows jsonb; estimate_rows jsonb;
begin
 select * into o from public.orders where id=p_order_id;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then
  raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';
 end if;
 select * into k from quartermaster79.packing where order_id=p_order_id and state='packed';
 select * into p from quartermaster79.postage_evidence where order_id=p_order_id;
 select * into h from quartermaster79.historical_packaging where order_id=p_order_id;

 begin
  acquisition_rows:=public.ironclad69_cost_read(p_order_id);
 exception when others then
  acquisition_rows:='[]'::jsonb;
 end;
 begin
  estimate_rows:=ironclad69.average_order_lines(o.items,null,true);
 exception when others then
  estimate_rows:='[]'::jsonb;
 end;
 result:=jsonb_build_object('version',1,'orderId',p_order_id,'orderBasisHash',public.command63_finance_basis(o),
  'acquisition',acquisition_rows,
  'weighted',(select costs from ironclad69.order_average_cost where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'))),
  'estimate',estimate_rows,
  'packaging',case when k.actual_material_minor is not null then jsonb_build_object('minor',k.actual_material_minor,'state','confirmed',
    'source','QUARTERMASTER packing '||k.order_id||' batch '||k.purchase_id)
   when h.packaging_minor is not null then jsonb_build_object('minor',h.packaging_minor,'state',h.cost_state,
     'source','QUARTERMASTER historical packaging '||h.order_id) else null end,
  'shipping',case when p.minor is not null then jsonb_build_object('minor',p.minor,'state','confirmed','source','QUARTERMASTER postage '||p.id)
   when h.postage_minor is not null then jsonb_build_object('minor',h.postage_minor,'state','confirmed',
     'source','QUARTERMASTER historical postage '||h.order_id) else null end);
 if octet_length(result::text)>120000 then raise exception 'Order cost evidence exceeds bounds';end if;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION eclipse_finance.check_recorded_costs(p_order uuid, p_document jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare evidence jsonb; prior jsonb; key text; proposed jsonb; current_row jsonb;
begin
 select document into prior from public.order_financial_records where order_id=p_order;
 for key in select unnest(array['packaging','shipping']) loop
  proposed:=p_document->'costs'->key;
  if proposed is not distinct from prior->'costs'->key then continue;end if;
  if (key='packaging' and proposed->>'source' like 'QUARTERMASTER packing %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER postage %')
    or (key='packaging' and proposed->>'source' like 'QUARTERMASTER historical packaging %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER historical postage %') then
   -- Lock the mutable source records through the save to prevent racing corrections.
   perform 1 from quartermaster79.packing where order_id=p_order for share;
   perform 1 from quartermaster79.postage_evidence where order_id=p_order for share;
   perform 1 from quartermaster79.historical_packaging where order_id=p_order for share;
   if evidence is null then evidence:=public.command63_financial_evidence(p_order);end if;
   current_row:=evidence->key;
   if proposed is distinct from current_row then
    raise exception 'Recorded fulfilment evidence changed. Reload before saving.' using errcode='40001';
   end if;
  end if;
 end loop;
end $function$;
