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
end $function$

