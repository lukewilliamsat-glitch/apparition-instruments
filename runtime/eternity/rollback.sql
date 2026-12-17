CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- The single landed acquisition pool. No separate material valuation.
  with units as (
    select b.remaining,b.quantity,
      case when b.cost_minor>=0 and b.quantity>0 and b.remaining between 1 and b.quantity
        and (
          (b.origin='receipt' and r.id is not null and po.state in ('partial','received')
           and l.component_id=b.component_id and l.received between b.quantity and l.quantity
           and e.batch_id is null)
          or (b.origin='opening' and e.total_minor=b.cost_minor and e.effective_date=b.cost_evidence_date
           and length(btrim(e.evidence))>=8 and e.evidence=b.evidence
           and e.evidence !~* 'material[ -]only|raw[ -]materials?')
        ) then b.cost_minor end landed_minor
    from ironclad69.batches b
    left join ironclad69.receipts r on r.id=b.receipt_id
    left join ironclad69.purchase_orders po on po.id=r.po_id
    left join ironclad69.purchase_lines l on l.id=b.line_id and l.po_id=po.id
    left join ironclad69.opening_evidence e on e.batch_id=b.id
    where b.component_id=p_component and b.remaining>0
  )
  select jsonb_build_object('units',coalesce(sum(remaining),0),
    'costedUnits',coalesce(sum(remaining) filter(where landed_minor is not null),0),
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$

;
CREATE OR REPLACE FUNCTION ironclad69.nexus_stock(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with pool as (
  select (p->>'units')::bigint units,(p->>'costedUnits')::bigint covered,(p->>'unitMicro')::numeric rate
  from (select ironclad69.weighted_pool(p_component) p) q
 ), stock as (
  select (select quantity from public.inventory where component_id=p_component) physical,
   dominion79.unavailable(p_component) blocked,
   (select coalesce(sum(l.quantity),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
    where l.component_id=p_component and h.state='held') held,
   (select coalesce(sum(p.quantity),0) from dominion79.provenance p join dominion79.holds h using(order_id)
    where p.component_id=p_component and h.state='consumed') consumed
 )
 , integrity as (
 select
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held' and (l.picked_units is null or l.quantity<0 or cardinality(l.picked_units)>l.quantity)) malformed,
  (select count(*) from (
   select u from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u where l.component_id=p_component and h.state='held'
   group by u having count(*)>1
  ) duplicates) duplicates,
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u
   where l.component_id=p_component and h.state='held' and not exists(
    select 1 from dominion79.active_units a join ironclad69.measurements m on m.id=a.unit_id
    join ironclad69.batches b on b.id=m.batch_id
    join ironclad69.set_members sm on sm.unit_id=m.id and sm.active
    join ironclad69.sets st on st.id=sm.set_id and st.state='allocated'
    where a.unit_id=u and a.order_id=l.order_id and b.component_id=p_component
      and st.component_id=p_component and m.quality='accepted'
   )) invalid_picks,
  (select coalesce(sum(cardinality(l.picked_units)),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held') picked
 )
 select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,
  'unitMicro',case when units=physical then rate end,
  'coverage',case when physical is null then 'missing' when units<>physical then 'unreconciled'
   when covered=0 then 'unknown' when covered<units then 'partial' else 'full' end,
  'basis',case when units=physical and covered>0 then 'estimated_landed' else 'unknown' end,
  'onHand',physical,'reserved',held,'protected',blocked-held,'consumedDominion',consumed,
  'available',case when physical>=blocked and held<=blocked and malformed=0 and duplicates=0 and invalid_picks=0 then physical-blocked end,
  'balanceDelta',physical-units,'exactPicked',picked,
  'reservationIntegrity',case when malformed>0 or duplicates>0 or invalid_picks>0 or held>blocked or physical<blocked then 'review' else 'consistent' end,
  'reservationIssues',jsonb_build_object('malformedLines',malformed,'duplicateUnits',duplicates,'invalidPicks',invalid_picks))
  from stock cross join pool cross join integrity
$function$

;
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
    ironclad69.reservations(i.component_id) as reserved,
    coalesce((select sum(pl.quantity-pl.received) from ironclad69.purchase_lines pl join ironclad69.purchase_orders po on po.id=pl.po_id
       where pl.component_id=i.component_id and po.state in('ordered','partial')),0) as incoming,
    coalesce((select count(*) from ironclad69.batches b join ironclad69.measurements m on m.batch_id=b.id
     where b.component_id=i.component_id and m.quality<>'retired'),0) as measured,
    coalesce((select count(*) from ironclad69.batches b join ironclad69.measurements m on m.batch_id=b.id
     where b.component_id=i.component_id and m.quality in('quarantine','rejected')),0) as quality_held,
    coalesce((select count(*) from ironclad69.sets s join ironclad69.set_members sm on sm.set_id=s.id and sm.active
     where s.component_id=i.component_id and s.state='allocated'),0) as allocated,
    (select sum(b.remaining) from ironclad69.batches b where b.component_id=i.component_id) as covered,
    (select sum(b.remaining) from ironclad69.batches b where b.component_id=i.component_id and b.cost_minor is not null) as known_units,
    (select round(sum(b.cost_minor::numeric*b.remaining/b.quantity)) from ironclad69.batches b
     where b.component_id=i.component_id and b.cost_minor is not null and b.remaining>0) as known_value_minor
   from public.inventory i join public.components cp on cp.id=i.component_id left join ironclad69.tracking t using(component_id)
   where (q='' or strpos(lower(cp.name||' '||cp.sku),q)>0) and (cat_filter is null or cp.category=cat_filter) and (c is null or i.component_id=c)
   and (supplier is null or exists(select from ironclad69.supplier_parts sp where sp.supplier_id=supplier and sp.component_id=i.component_id)
        or exists(select from ironclad69.purchase_orders p join ironclad69.purchase_lines l on l.po_id=p.id where p.supplier_id=supplier and l.component_id=i.component_id))
   and (batch is null or exists(select from ironclad69.batches bt where bt.id=batch and bt.component_id=i.component_id))
  ), counted as (
   select *,greatest(physical-reserved-allocated-quality_held,0) as available,
   (revision is not null and coalesce(covered,0)<>physical) or reserved+allocated+quality_held>physical as reconciliation
   from base
  ) select coalesce(jsonb_agg(to_jsonb(v)),'[]') into result
  from (select *,case when target is not null and available<=low then greatest(target-available-incoming,0) end as suggested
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
CREATE OR REPLACE FUNCTION public.command63_financial_nexus(p_order_ids uuid[] DEFAULT NULL::uuid[], p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_expected text DEFAULT NULL::text, p_cursor_day date DEFAULT NULL::date, p_cursor_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare
 actor uuid:=public.command63_finance_actor(); report boolean:=p_order_ids is null;
 scope jsonb; rec jsonb; digest text; rows jsonb:='[]'; revision text; groups jsonb; report_day date; used int:=0;
begin
 if report then
  if p_from is null or p_to is null then raise exception 'Choose a reporting period' using errcode='22023';end if;
  scope:=public.omniscience92_scope(p_from,p_to);
  if (scope->>'orders')::int>500 then raise exception 'Reduce period to 500 sales' using errcode='54000';end if;
 elsif p_from is not null or p_to is not null or cardinality(p_order_ids) not between 1 and 100
 or cardinality(p_order_ids)<>(select count(distinct id) from unnest(p_order_ids) id) then
  raise exception 'Choose 1–100 distinct orders' using errcode='22023';
 end if;
 for rec, report_day in select eclipse_finance.nexus_b1_row(o),
  case when o.sales_channel='WEBSITE' then (o.paid_at at time zone 'Europe/London')::date
  else coalesce(o.order_date,(o.created_at at time zone 'Europe/London')::date) end from public.orders o
 where (not report and o.id=any(p_order_ids)) or (report and o.payment_status in ('paid','partially_refunded','refunded')
 and case when o.sales_channel='WEBSITE' then (o.paid_at at time zone 'Europe/London')::date
 else coalesce(o.order_date,(o.created_at at time zone 'Europe/London')::date) end between p_from and p_to)
 order by o.id limit 501 loop
  digest:=encode(sha256(convert_to(rec::text,'UTF8')),'hex');
  if report then
   rec:=(rec-'savedDocument'-'document'-'acquisition'-'fulfilment'-'calculation')||jsonb_build_object(
    'day',report_day,
    'adMinor',case when rec#>>'{advertisingEvidence,observedPair}'='true' then rec#>'{calculation,feesByCategory,advertising}' end,
    'feesKnownMinor',rec#>'{calculation,knownFeesMinor}',
    'contribution',rec#>'{calculation,contributionMinor}','partial',rec#>'{calculation,partialMinor}',
    'acquisition',rec#>'{calculation,cogsMinor}','estimatedCost',exists(select from jsonb_array_elements(rec#>'{document,lines}') l where l->>'costState'='estimated'));
  end if;
  rec:=rec||jsonb_build_object('evidenceVersion',digest);
  used:=used+octet_length(rec::text);
  if used>4194304 then raise exception 'Reduce order scope' using errcode='54000';end if;
  rows:=rows||jsonb_build_array(rec);
 end loop;
 if jsonb_array_length(rows)<>coalesce(cardinality(p_order_ids),(scope->>'orders')::int) then raise exception 'Order scope changed. Reload' using errcode='PT409';end if;
 revision:=encode(sha256(convert_to(coalesce(scope::text,'')||rows::text,'UTF8')),'hex');
 if p_expected is not null and revision<>p_expected then raise exception 'Evidence changed. Reload' using errcode='PT409';end if;
 if report then
  select coalesce(jsonb_agg(to_jsonb(g) order by currency),'[]') into groups from (
   select r->>'currency' currency,count(*) orders,count(r->>'acquisition') "acquisitionKnown",
    count(*) filter(where (r->>'estimatedCost')::boolean and r->>'acquisition' is not null) "acquisitionEstimated",
    sum((r->>'acquisition')::bigint) "acquisitionMinor",
    count(*) filter(where r->>'kind'='complete') complete,count(*) filter(where r->>'kind'='estimated') estimated,
    count(*) filter(where r->>'kind'='partial') partial,count(*) filter(where r->>'kind'='review') review,
    count(*) filter(where r->>'kind'='unavailable') unavailable,count(*) filter(where r->>'kind' in ('notApplicable','unknown')) "unknown",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='complete') "completeMinor",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='estimated') "estimatedMinor"
   from jsonb_array_elements(rows) r where r->>'classifiedTest'='false' and r->>'archived'='false' group by 1) g;
 end if;
 return jsonb_build_object('version',1,'observedAt',statement_timestamp(),'scopeRevision',revision,
  'page',case when report then public.omniscience74_orders(p_from,p_to,p_cursor_day,p_cursor_id) end,'ledgerRevision',scope->'revision','records',rows,'groups',groups);
end $function$;
