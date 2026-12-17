CREATE OR REPLACE FUNCTION public.ironclad69_read(p_view text, p_filter jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare who uuid:=ironclad69.actor(); lim int; off int; q text; cat_filter text; c text; batch uuid; supplier uuid; status text;
 selected uuid; result jsonb; 
begin
 if jsonb_typeof(p_filter) is distinct from 'object' or octet_length(p_filter::text)>2000 then raise exception 'Invalid query';end if;
 lim:=case when p_filter?'limit' then ironclad69.integer(p_filter->'limit',1,100) else 25 end;
 off:=case when p_filter?'offset' then ironclad69.integer(p_filter->'offset',0,10000) else 0 end;
 q:=lower(ironclad69.clean(p_filter->>'q',0,100));cat_filter:=p_filter->>'category';c:=p_filter->>'componentId';
 batch:=(nullif(p_filter->>'batchId',''))::uuid;supplier:=(nullif(p_filter->>'supplierId',''))::uuid;
 status:=p_filter->>'status';selected:=(nullif(p_filter->>'id',''))::uuid;
 case p_view
 when 'inventory' then
  with base as (
   select i.component_id,cp.sku,cp.name,cp.category,i.quantity as physical,i.stock_unit,t.revision,t.low,t.target,
    coalesce((select sum(pl.quantity-pl.received) from ironclad69.purchase_lines pl join ironclad69.purchase_orders po on po.id=pl.po_id
       where pl.component_id=i.component_id and po.state in('ordered','partial')),0) as incoming,
    coalesce((select count(*) from ironclad69.batches b join ironclad69.measurements m on m.batch_id=b.id
     where b.component_id=i.component_id and m.quality<>'retired'),0) as measured,
    coalesce((select count(*) from ironclad69.batches b join ironclad69.measurements m on m.batch_id=b.id
     where b.component_id=i.component_id and m.quality in('quarantine','rejected')),0) as quality_held,
    coalesce((select count(*) from ironclad69.sets s join ironclad69.set_members sm on sm.set_id=s.id and sm.active
     where s.component_id=i.component_id and s.state='allocated'),0) as allocated
   from public.inventory i join public.components cp on cp.id=i.component_id left join ironclad69.tracking t using(component_id)
   where (q='' or strpos(lower(cp.name||' '||cp.sku),q)>0) and (cat_filter is null or cp.category=cat_filter) and (c is null or i.component_id=c)
   and (supplier is null or exists(select from ironclad69.supplier_parts sp where sp.supplier_id=supplier and sp.component_id=i.component_id)
        or exists(select from ironclad69.purchase_orders p join ironclad69.purchase_lines l on l.po_id=p.id where p.supplier_id=supplier and l.component_id=i.component_id))
   and (batch is null or exists(select from ironclad69.batches bt where bt.id=batch and bt.component_id=i.component_id))
  ), pooled as materialized (
   select base.*,ironclad69.nexus_stock(component_id) as pool from base
  ), counted as (
   select *, (pool->>'reserved')::bigint as reserved,
    (pool->>'units')::bigint as covered,(pool->>'costedUnits')::bigint as known_units,
    (pool->>'knownValueMinor')::numeric as known_value_minor,
    (pool->>'available')::bigint as available,
    (pool->>'balanceDelta' is distinct from '0' or pool->>'reservationIntegrity' is distinct from 'consistent') as reconciliation
   from pooled
  ) select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result
  from (select *,case when not reconciliation and target is not null and available<=low then greatest(target-available-incoming,0) end as suggested
   from counted where (not coalesce((p_filter->>'measured')::boolean,false) or measured>0)
   and (status is null or case status when 'low' then available>0 and available<=low when 'out' then available=0
         when 'incoming' then incoming>0 when 'reconciliation' then reconciliation else false end)
   order by component_id limit lim offset off) v;
 when 'suppliers' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select s.id,s.name,s.reference,s.site,s.contact,s.location,s.currency,s.notes,s.active,
    (select count(*) from ironclad69.purchase_orders o where o.supplier_id=s.id) as purchase_count,
    (select count(distinct p.component_id) from ironclad69.supplier_parts p where p.supplier_id=s.id) as linked_components
   from ironclad69.suppliers s where q='' or strpos(lower(s.name||' '||s.reference),q)>0 order by s.active desc,s.name,s.id limit lim offset off) v;
 when 'purchaseChoices' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select i.component_id,cp.name,cp.sku,cp.manufacturer,
   (select case when count(distinct pl.part_no)=1 then min(pl.part_no) end
     from ironclad69.purchase_lines pl join ironclad69.purchase_orders po on po.id=pl.po_id
     where pl.component_id=i.component_id and po.supplier_id=supplier and po.state in('ordered','partial','received') and pl.part_no<>'') as part_no
   from public.inventory i join public.components cp on cp.id=i.component_id
   where i.stock_unit='item' and (q='' or strpos(lower(cp.name||' '||cp.sku||' '||cp.manufacturer),q)>0)
   order by (not cp.active),cp.name,i.component_id limit least(lim,25) offset off) v;
 when 'purchases' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select o.id,o.reference,o.state,s.name as supplier,o.supplier_id,o.currency,o.method,o.charges,o.evidence,o.notes,o.revision,
   coalesce(o.purchase_date,(o.created_at at time zone 'Europe/London')::date) as purchase_date,
   (select sum(pl.quantity) from ironclad69.purchase_lines pl where pl.po_id=o.id) as ordered_qty,
   (select sum(pl.received) from ironclad69.purchase_lines pl where pl.po_id=o.id) as received_qty,
   (select coalesce(sum(pl.merchandise_minor+pl.allocation_minor),0) from ironclad69.purchase_lines pl where pl.po_id=o.id) as total_minor
   from ironclad69.purchase_orders o join ironclad69.suppliers s on s.id=o.supplier_id
   where (selected is null or o.id=selected) and (supplier is null or o.supplier_id=supplier) and (status is null or o.state=status) and (q='' or strpos(lower(o.reference||' '||s.name),q)>0)
   order by o.created_at desc,o.id limit lim offset off) v;
 when 'purchaseLines' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select l.id,l.component_id,c0.name,l.part_no,l.quantity,l.received,l.supplier_unit_minor,l.merchandise_minor,l.allocation_minor
   from ironclad69.purchase_lines l join public.components c0 on c0.id=l.component_id where l.po_id=selected order by l.seq) v;
 when 'batches' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select b.id,b.component_id,b.origin,b.quantity,b.remaining,b.cost_minor,b.lot,b.evidence,b.notes,b.received_at,
    r.reference as receipt_ref,o.reference as purchase_ref,s.name as supplier,l.part_no,
    (select count(*) from ironclad69.measurements m where m.batch_id=b.id and m.quality<>'retired') as measured
   from ironclad69.batches b left join ironclad69.receipts r on r.id=b.receipt_id left join ironclad69.purchase_orders o on o.id=r.po_id
   left join ironclad69.suppliers s on s.id=o.supplier_id left join ironclad69.purchase_lines l on l.id=b.line_id
   where (c is null or b.component_id=c) and (supplier is null or o.supplier_id=supplier) order by b.received_at desc,b.id limit lim offset off) v;
 when 'measurements' then
  if batch is null and c is null then raise exception 'Choose a batch or component';end if;
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select m.id,m.batch_id,b.component_id,m.slot,m.nominal_ohm,m.resistance_ohm,m.quality,m.taper,m.shaft,m.measured_at,m.notes,
    b.cost_minor,b.quantity as batch_quantity,exists(select from ironclad69.set_members sm where sm.unit_id=m.id and sm.active) as allocated
   from ironclad69.measurements m join ironclad69.batches b on b.id=m.batch_id
   where (batch is null or m.batch_id=batch) and (c is null or b.component_id=c) order by m.slot,m.id limit lim offset off) v;
 when 'sets' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select s.id,s.component_id,s.state,s.tolerance_bp,s.created_at,
   (select jsonb_agg(jsonb_build_object('id',m.id,'ohm',m.resistance_ohm) order by m.resistance_ohm,m.id)
      from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id where sm.set_id=s.id) as units
   from ironclad69.sets s where c is null or s.component_id=c order by s.created_at desc,s.id limit lim offset off) v;
 when 'movements' then
  if c is null then raise exception 'Choose a component';end if;
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select id,component_id,kind,previous,delta,resulting,reason,source,actor,created_at from ironclad69.movements
   where component_id=c order by id desc limit lim offset off) v;
 when 'stocktakes' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select t.id,t.state,t.reason,t.created_at,t.applied_at from ironclad69.stocktakes t
   order by t.created_at desc,t.id limit lim offset off) v;
 when 'stocktakeLines' then
  select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result from(
   select l.component_id,cp.name,l.expected,l.counted,l.revision,l.revision<>t.revision as stale
   from ironclad69.stocktake_lines l join public.components cp on cp.id=l.component_id join ironclad69.tracking t on t.component_id=l.component_id
   where l.stocktake_id=selected order by l.component_id) v;
 else raise exception 'Unknown inventory view';
 end case;
 return result;
end $function$

;
