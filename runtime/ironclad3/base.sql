CREATE OR REPLACE FUNCTION ironclad69."integer"(p jsonb, lo bigint, hi bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare n numeric;
begin
 if jsonb_typeof(p) is distinct from 'number' or p::text !~ '^-?[0-9]{1,16}$' then raise exception 'Expected a whole number';end if;
 n:=p::text::numeric;if n<lo or n>hi then raise exception 'Number out of range';end if;return n::bigint;
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.clean(p text, lo integer, hi integer)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare s text:=trim(coalesce(p,''));
begin
 if length(s) not between lo and hi or s ~ '[[:cntrl:]]' then raise exception 'Invalid text length or characters';end if;
 return s;
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.business_date(value text)
 RETURNS date
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare current_day date:=(now() at time zone 'Europe/London')::date; chosen date;
begin
 if value is null or value='' then return current_day;end if;
 if value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Enter a valid purchase or receipt date';end if;
 chosen:=value::date;
 if chosen<date '1900-01-01' or chosen>current_day then raise exception 'Date must not be in the future';end if;
 return chosen;
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.purchase_plan116a(p_purchase uuid, p_edit jsonb, p_before jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare h jsonb:=p_before->'header'; prior jsonb:=p_before->'lines'; incoming jsonb:=p_edit->'lines';
 supplier uuid; ref text; currency_code text; method text; effective jsonb; invoice_charges jsonb;
 payment jsonb:=p_edit->'payment'; payment_delta bigint:=0; invoice_total bigint; total_cost bigint; shared bigint;
 line jsonb; old_line jsonb; line_key uuid; new_lines jsonb:='[]'; changes jsonb:='[]'; seen uuid[]:='{}';
 position_index integer:=0; q integer; received_q integer; component text; part text; unit_minor bigint;
 merch bigint; share bigint; weight numeric; total_weight numeric; applied bigint:=0; cumulative numeric:=0; upper_share bigint;
 line_total bigint; batch record; quantity_before bigint; proposed bigint;
 received_diff bigint:=0; on_hand_value_delta numeric:=0; used_value_delta numeric:=0; used_units bigint:=0; count_received int:=0;
begin
 if jsonb_typeof(p_edit) is distinct from 'object' or octet_length(p_edit::text)>26000 or h->>'state'='cancelled'
    or jsonb_typeof(incoming) is distinct from 'array' or jsonb_array_length(incoming) not between 1 and 30 then
   raise exception 'Choose an editable purchase and one to 30 component lines';
 end if;
 if ironclad69.integer(p_edit->'revision',0,9007199254740991)<>(h->>'revision')::bigint then
   raise exception 'Purchase changed. Reload it before editing.' using errcode='40001';
 end if;
 supplier:=(p_edit->>'supplierId')::uuid;
 if not exists(select 1 from ironclad69.suppliers s where s.id=supplier and (s.active or s.id=(h->>'supplier_id')::uuid))
   then raise exception 'Choose an available supplier';end if;
 ref:=ironclad69.clean(p_edit->>'reference',1,100);
 if exists(select 1 from ironclad69.purchase_orders p where p.id<>p_purchase and p.supplier_id=supplier and lower(btrim(p.reference))=lower(ref))
   then raise exception 'This supplier already has a purchase with that reference' using errcode='23505';end if;
 currency_code:=upper(ironclad69.clean(p_edit->>'currency',3,3));
 if currency_code !~ '^[A-Z]{3}$' then raise exception 'Enter a three-letter invoice currency';end if;
 method:=p_edit->>'method';
 if coalesce(method,'') not in ('quantity','value','manual') then raise exception 'Choose a supported cost allocation';end if;
 invoice_charges:=p_edit->'charges';
 if jsonb_typeof(invoice_charges) is distinct from 'object' or exists(select 1 from jsonb_object_keys(invoice_charges) k
   where k not in ('freight','duty','nonRecoverableTax','extra','credit')) then raise exception 'Invalid purchasing charge';end if;
 select coalesce(sum(case when key='credit' then -1 else 1 end*ironclad69.integer(value,0,1000000000)),0)
   into shared from jsonb_each(invoice_charges);
 invoice_total:=shared+(select sum(ironclad69.integer(x->'gbpMinor',0,1000000000000)) from jsonb_array_elements(incoming) x);
 if invoice_total<0 then raise exception 'Credits cannot exceed purchase cost';end if;
 effective:=invoice_charges;
 if p_before#>>'{payment,paidMinor}' is not null and jsonb_typeof(payment) is distinct from 'object' then
   raise exception 'Retain or correct the existing actual payment and evidence';
 end if;
 if jsonb_typeof(payment)='object' then
  total_cost:=ironclad69.integer(payment->'paidMinor',0,1000000000000);
  payment_delta:=total_cost-invoice_total;
  if coalesce(payment->>'treatment','') not in ('exchange','credit','adjustment') or payment->>'treatment'='credit' and payment_delta>0 then
    raise exception 'Choose an appropriate payment reconciliation treatment';end if;
  payment:=jsonb_build_object('paidMinor',total_cost,'invoice',invoice_total,'charges',invoice_charges,
   'treatment',payment->>'treatment','evidence',ironclad69.clean(payment->>'evidence',3,300));
  if payment->>'treatment'='exchange' and payment_delta<>0 then method:='value';end if;
  if payment_delta<0 then effective:=jsonb_set(effective,'{credit}',to_jsonb(coalesce((effective->>'credit')::bigint,0)-payment_delta),true);
  elsif payment_delta>0 then effective:=jsonb_set(effective,'{extra}',to_jsonb(coalesce((effective->>'extra')::bigint,0)+payment_delta),true);end if;
 else total_cost:=invoice_total;payment:=null;end if;
 shared:=shared+payment_delta;
 select sum(case when method='quantity' then ironclad69.integer(x->'quantity',1,100000)
    else ironclad69.integer(x->'gbpMinor',0,1000000000000) end) into total_weight from jsonb_array_elements(incoming) x;
 if method='value' and total_weight=0 and shared<>0 then raise exception 'Value allocation requires a positive component cost';end if;
 for line in select value from jsonb_array_elements(incoming) loop
  position_index:=position_index+1;
  line_key:=nullif(line->>'lineId','')::uuid;
  if line_key=any(seen) then raise exception 'Duplicate purchase line identity';end if;
  old_line:=null;
  if line_key is not null then
   select x into old_line from jsonb_array_elements(prior) x where x->>'id'=line_key::text;
   if old_line is null then raise exception 'Purchase line is no longer available';end if;
   seen:=array_append(seen,line_key);
  end if;
  q:=ironclad69.integer(line->'quantity',1,100000);
  received_q:=coalesce((old_line->>'received')::int,0);
  count_received:=count_received+received_q;
  component:=ironclad69.clean(line->>'componentId',1,120);
  if not exists(select 1 from public.inventory i where i.component_id=component and i.stock_unit='item')
     then raise exception 'Choose an existing item inventory component';end if;
  if q<received_q or (received_q>0 or exists(select 1 from ironclad69.batches b where b.line_id=line_key))
    and component is distinct from old_line->>'component_id' then
    raise exception 'Received components and quantities require an audited physical stock correction';
  end if;
  part:=ironclad69.clean(line->>'partNo',0,100);
  unit_minor:=case when jsonb_typeof(line->'unitMinor')='number' then ironclad69.integer(line->'unitMinor',0,100000000) end;
  merch:=ironclad69.integer(line->'gbpMinor',0,1000000000000);
  if method='manual' then share:=ironclad69.integer(line->'allocationMinor',-10000000000,10000000000);
  elsif total_weight=0 then share:=0;
  else
   weight:=case when method='quantity' then q else merch end;
   cumulative:=cumulative+weight;
   upper_share:=trunc(shared::numeric*cumulative/total_weight)::bigint;
   share:=upper_share-applied;
  end if;
  applied:=applied+share;
  line_total:=merch+share;
  if line_total<0 then raise exception 'Purchase line total cannot be negative';end if;
  new_lines:=new_lines||jsonb_build_array(jsonb_build_object('id',line_key,'seq',position_index,'component_id',component,'part_no',part,
    'quantity',q,'received',received_q,'supplier_unit_minor',unit_minor,'merchandise_minor',merch,'allocation_minor',share));
  if received_q>0 and (q<>(old_line->>'quantity')::int or line_total<>(old_line->>'merchandise_minor')::bigint+(old_line->>'allocation_minor')::bigint) then
   quantity_before:=0;
   for batch in select b.id,b.quantity,b.remaining,b.cost_minor
     from ironclad69.batches b where b.line_id=line_key
     order by b.received_at,b.id
   loop
    if batch.cost_minor is null then raise exception 'Receipt has no original cost. Reconcile its evidence before repricing';end if;
    proposed:=trunc(line_total::numeric*(quantity_before+batch.quantity)/q)::bigint-trunc(line_total::numeric*quantity_before/q)::bigint;
    quantity_before:=quantity_before+batch.quantity;
    if proposed<>batch.cost_minor then
     received_diff:=received_diff+proposed-batch.cost_minor;
     on_hand_value_delta:=on_hand_value_delta+(proposed-batch.cost_minor)::numeric*batch.remaining/batch.quantity;
     used_value_delta:=used_value_delta+(proposed-batch.cost_minor)::numeric*(batch.quantity-batch.remaining)/batch.quantity;
     used_units:=used_units+(batch.quantity-batch.remaining);
     changes:=changes||jsonb_build_array(jsonb_build_object('id',batch.id,'previous',batch.cost_minor,'corrected',proposed,
       'quantity',batch.quantity,'remaining',batch.remaining));
    end if;
   end loop;
   if quantity_before<>received_q then raise exception 'Receipt quantities do not reconcile. Review physical receipt evidence first';end if;
  end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(prior) x where not((x->>'id')::uuid=any(seen))
       and ((x->>'received')::int>0 or exists(select 1 from ironclad69.batches b where b.line_id::text=x->>'id'))) then
   raise exception 'A received purchase line cannot be removed';
 end if;
 if applied<>shared then raise exception 'Exceptional allocations must reconcile to the purchase total';end if;
 return jsonb_build_object('header',jsonb_build_object('supplier_id',supplier,'reference',ref,'currency',currency_code,'method',method,
   'charges',effective,'evidence',ironclad69.clean(p_edit->>'evidence',0,300),'notes',ironclad69.clean(p_edit->>'notes',0,300),
   'purchase_date',ironclad69.business_date(p_edit->>'date'),
   'state',case when count_received=0 then h->>'state' when exists(select 1 from jsonb_array_elements(new_lines) x
     where (x->>'received')::int<(x->>'quantity')::int) then 'partial' else 'received' end),
   'payment',payment,'lines',new_lines,
   'impact',jsonb_build_object('invoiceMinor',invoice_total,'totalMinor',total_cost,'receivedUnits',count_received,
      'receivedDeltaMinor',received_diff,'remainingDeltaMinor',round(on_hand_value_delta),
      'consumedDeltaMinor',round(used_value_delta),'consumedUnits',used_units,'batches',changes));
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.purchase_revision116a(p_purchase uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('header',to_jsonb(p),
    'lines',coalesce((select jsonb_agg(to_jsonb(l) order by l.seq) from
      (select pl.*,c.name,c.sku from ironclad69.purchase_lines pl join public.components c on c.id=pl.component_id where pl.po_id=p.id) l),'[]'),
    'payment',coalesce(
      (select h.after_values->'payment' from ironclad69.purchase_correction116a h where h.purchase_id=p.id order by h.changed_at desc,h.id desc limit 1),
      (select jsonb_build_object('invoice',x.invoice,'paidMinor',x.paid,'treatment',x.treatment,'evidence',x.evidence,'charges',x.invoice_charges)
       from ironclad69.payment116 x where x.purchase_id=p.id order by x.at desc,x.request_id desc limit 1)),
    'history',coalesce((select jsonb_agg(to_jsonb(x) order by x.changed_at desc,x.id desc)
      from (select h.id,h.reason,h.actor,h.changed_at,
        h.impact-'batches' as impact, h.before_values->'header' as previous_header,
        h.after_values->'header' as corrected_header,to_jsonb(r) as reconciliation
        from ironclad69.purchase_correction116a h left join ironclad69.purchase_reconciliation116a r on r.correction_id=h.id
        where h.purchase_id=p.id order by h.changed_at desc,h.id desc limit 20) x),'[]'))
 from ironclad69.purchase_orders p where p.id=p_purchase
$function$
;
