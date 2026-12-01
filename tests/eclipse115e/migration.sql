begin;
set local lock_timeout='3s';
set local statement_timeout='20s';

create function public.command63_financial_evidence(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='5s' as $$
declare
 actor uuid:=public.command63_finance_actor();
 o public.orders%rowtype;
 k quartermaster79.packing%rowtype;
 p quartermaster79.postage_evidence%rowtype;
 result jsonb;
begin
 select * into o from public.orders where id=p_order_id;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then
  raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';
 end if;
 select * into k from quartermaster79.packing where order_id=p_order_id and state='packed';
 select * into p from quartermaster79.postage_evidence where order_id=p_order_id;
 result:=jsonb_build_object('version',1,'orderId',p_order_id,'orderBasisHash',public.command63_finance_basis(o),
  'acquisition',public.ironclad69_cost_read(p_order_id),
  'packaging',case when k.actual_material_minor is not null then jsonb_build_object('minor',k.actual_material_minor,'state','confirmed',
    'source','QUARTERMASTER packing '||k.order_id||' batch '||k.purchase_id) else null end,
  'shipping',case when p.minor is not null then jsonb_build_object('minor',p.minor,'state','confirmed','source','QUARTERMASTER postage '||p.id) else null end);
 if octet_length(result::text)>120000 then raise exception 'Order cost evidence exceeds bounds';end if;
 return result;
end $$;
revoke all on function public.command63_financial_evidence(uuid) from public,anon,authenticated,service_role;
grant execute on function public.command63_financial_evidence(uuid) to authenticated;

-- Freeze each accepted value in the normal append-only financial revision.
-- Recheck newly copied fulfilment evidence under the existing save transaction.
create function eclipse_finance.check_recorded_costs(p_order uuid,p_document jsonb) returns void
language plpgsql set search_path='' as $$
declare evidence jsonb; prior jsonb; key text; proposed jsonb; current_row jsonb;
begin
 select document into prior from public.order_financial_records where order_id=p_order;
 for key in select unnest(array['packaging','shipping']) loop
  proposed:=p_document->'costs'->key;
  if proposed is not distinct from prior->'costs'->key then continue;end if;
  if (key='packaging' and proposed->>'source' like 'QUARTERMASTER packing %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER postage %') then
   -- Lock the mutable source records through the save to prevent racing corrections.
   perform 1 from quartermaster79.packing where order_id=p_order for share;
   perform 1 from quartermaster79.postage_evidence where order_id=p_order for share;
   if evidence is null then evidence:=public.command63_financial_evidence(p_order);end if;
   current_row:=evidence->key;
   if proposed is distinct from current_row then
    raise exception 'Recorded fulfilment evidence changed. Reload before saving.' using errcode='40001';
   end if;
  end if;
 end loop;
end $$;
revoke all on function eclipse_finance.check_recorded_costs(uuid,jsonb) from public,anon,authenticated,service_role;

do $$
declare src text; marker text:='perform public.command63_finance_validate(p_document,o.items,o.currency);';
begin
 src:=pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure);
 if position(marker in src)=0 or position('check_recorded_costs' in src)>0 then raise exception 'Unexpected financial save baseline';end if;
 execute replace(src,marker,'perform eclipse_finance.check_recorded_costs(p_order_id,p_document);'||marker);
end $$;
commit;
