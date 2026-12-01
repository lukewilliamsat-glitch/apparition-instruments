begin;
set local lock_timeout='3s';

create unique index ironclad116a_supplier_reference_ci
 on ironclad69.purchase_orders(supplier_id,lower(btrim(reference)));

create table ironclad69.purchase_correction116a(
 id uuid primary key, purchase_id uuid not null references ironclad69.purchase_orders(id),
 actor uuid not null, reason text not null, changed_at timestamptz not null default clock_timestamp(),
 request_hash text not null, before_values jsonb not null, after_values jsonb not null,
 impact jsonb not null, receipt jsonb not null
);
create index purchase_correction116a_purchase on ironclad69.purchase_correction116a(purchase_id,changed_at desc);
create table ironclad69.purchase_reconciliation116a(
 correction_id uuid primary key references ironclad69.purchase_correction116a(id),
 actor uuid not null, disposition text not null check (disposition in ('reviewed','recorded')),
 evidence text not null, recorded_at timestamptz not null default clock_timestamp()
);
alter table ironclad69.purchase_correction116a enable row level security;
alter table ironclad69.purchase_reconciliation116a enable row level security;
revoke all on ironclad69.purchase_correction116a,ironclad69.purchase_reconciliation116a from public,anon,authenticated,service_role;

-- Keep the authoritative GBP invoice line total. The legacy minor-unit unit price
-- is display/supplier evidence and can round away fractions of a penny.
do $patch$
declare src text; marker text:='merch:=case when currency_code=''GBP'' then qty*price else ironclad69.integer(x->''gbpMinor'',0,1000000000000) end;';
begin
 src:=pg_get_functiondef('public.ironclad69_write(uuid,text,jsonb)'::regprocedure);
 if (length(src)-length(replace(src,marker,'')))/length(marker)=2 then
  execute replace(src,marker,$$merch:=case when currency_code='GBP' and coalesce(jsonb_typeof(x->'gbpMinor'),'null')='null'
    then qty*price else ironclad69.integer(x->'gbpMinor',0,1000000000000) end;$$);
 elsif position('qty*price' in src)>0 and position('jsonb_typeof(x->''gbpMinor'')' in src)=0 then
  raise exception 'Unexpected purchase writer cost expression';
 end if;
end $patch$;

create function ironclad69.purchase_revision116a(p_purchase uuid) returns jsonb
language sql stable set search_path='' as $$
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
$$;

create function ironclad69.purchase_plan116a(p_purchase uuid,p_edit jsonb,p_before jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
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
end $$;

create function public.ironclad116a_purchase_read(p_purchase uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform ironclad69.actor();
 return ironclad69.purchase_revision116a(p_purchase);
end $$;

create function public.ironclad116a_purchase_edit(p_purchase uuid,p_request uuid,p_edit jsonb,p_preview text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare actor uuid:=ironclad69.actor(); prior jsonb; plan jsonb; head jsonb; item jsonb; batch jsonb; reason text; token text; h text;
 old_request ironclad69.purchase_correction116a%rowtype; receipt jsonb; old_total bigint;
begin
 if p_purchase is null or jsonb_typeof(p_edit) is distinct from 'object' or octet_length(p_edit::text)>26000 then
   raise exception 'Invalid purchase correction';end if;
 if p_request is not null then
   perform pg_advisory_xact_lock(hashtextextended('ironclad116a-edit:'||p_request,0));
   h:=encode(sha256(convert_to(jsonb_build_array(p_purchase,p_edit,p_preview)::text,'UTF8')),'hex');
   select * into old_request from ironclad69.purchase_correction116a where id=p_request;
   if found then
    if old_request.actor<>actor or old_request.request_hash<>h then raise exception 'Request already used' using errcode='23505';end if;
    return old_request.receipt||jsonb_build_object('replayed',true);
   end if;
   perform 1 from ironclad69.purchase_orders where id=p_purchase for update;
   perform 1 from public.inventory i where i.component_id in
     (select l.component_id from ironclad69.purchase_lines l where l.po_id=p_purchase)
     order by i.component_id for update;
 end if;
 prior:=ironclad69.purchase_revision116a(p_purchase);
 if prior is null then raise exception 'Purchase is unavailable';end if;
 plan:=ironclad69.purchase_plan116a(p_purchase,p_edit,prior);
 head:=plan->'header';
 select coalesce(sum((x->>'merchandise_minor')::bigint+(x->>'allocation_minor')::bigint),0)
   into old_total from jsonb_array_elements(prior->'lines') x;
 token:=encode(sha256(convert_to(jsonb_build_array(p_purchase,p_edit,plan)::text,'UTF8')),'hex');
 if p_request is null then
   return jsonb_build_object('preview',token,'previousTotalMinor',old_total)||(plan->'impact');
 end if;
 reason:=ironclad69.clean(p_edit->>'reason',3,300);
 if (plan#>>'{impact,receivedUnits}')::int>0 and p_preview is distinct from token then
   raise exception 'Purchase or receipt stock changed. Review the financial impact again.' using errcode='40001';
 end if;
 update ironclad69.purchase_orders set supplier_id=(head->>'supplier_id')::uuid,reference=head->>'reference',currency=head->>'currency',
   method=head->>'method',charges=head->'charges',evidence=head->>'evidence',notes=head->>'notes',
   purchase_date=(head->>'purchase_date')::date,state=head->>'state',revision=revision+1 where id=p_purchase;
 -- Temporarily free positive sequence numbers without dropping any receipt-linked ID.
 delete from ironclad69.purchase_lines l where l.po_id=p_purchase and not exists
   (select 1 from jsonb_array_elements(plan->'lines') x where x->>'id'=l.id::text);
 update ironclad69.purchase_lines set seq=-seq where po_id=p_purchase;
 for item in select value from jsonb_array_elements(plan->'lines') loop
  insert into ironclad69.purchase_lines(id,po_id,seq,component_id,part_no,quantity,received,supplier_unit_minor,merchandise_minor,allocation_minor)
  values(coalesce((item->>'id')::uuid,gen_random_uuid()),p_purchase,(item->>'seq')::int,item->>'component_id',item->>'part_no',
     (item->>'quantity')::int,(item->>'received')::int,(item->>'supplier_unit_minor')::bigint,(item->>'merchandise_minor')::bigint,(item->>'allocation_minor')::bigint)
  on conflict(id) do update set seq=excluded.seq,component_id=excluded.component_id,part_no=excluded.part_no,quantity=excluded.quantity,
    supplier_unit_minor=excluded.supplier_unit_minor,merchandise_minor=excluded.merchandise_minor,allocation_minor=excluded.allocation_minor;
  if item->>'part_no'<>'' then insert into ironclad69.supplier_parts(supplier_id,component_id,part_no)
    values((head->>'supplier_id')::uuid,item->>'component_id',item->>'part_no') on conflict do nothing;end if;
 end loop;
 for batch in select value from jsonb_array_elements(plan#>'{impact,batches}') loop
  update ironclad69.batches set cost_minor=(batch->>'corrected')::bigint where id=(batch->>'id')::uuid;
 end loop;
 receipt:=jsonb_build_object('id',p_purchase,'correctionId',p_request,'revision',(prior#>>'{header,revision}')::bigint+1,
   'requiresReconciliation',(plan#>>'{impact,consumedUnits}')::bigint>0);
 insert into ironclad69.purchase_correction116a
 values(p_request,p_purchase,actor,reason,clock_timestamp(),h,prior-'history',
   ((ironclad69.purchase_revision116a(p_purchase)-'history')||jsonb_build_object('payment',plan->'payment')),plan->'impact',receipt);
 return receipt;
end $$;

create function public.ironclad116a_reconcile(p_correction uuid,p_disposition text,p_evidence text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=ironclad69.actor(); proof text:=ironclad69.clean(p_evidence,5,300); existing ironclad69.purchase_reconciliation116a%rowtype;
begin
 if coalesce(p_disposition,'') not in ('reviewed','recorded') or not exists
    (select 1 from ironclad69.purchase_correction116a where id=p_correction and (impact->>'consumedUnits')::bigint>0) then
   raise exception 'Choose a pending consumed-stock cost correction';end if;
 insert into ironclad69.purchase_reconciliation116a(correction_id,actor,disposition,evidence)
 values(p_correction,actor,p_disposition,proof) on conflict do nothing;
 select * into strict existing from ironclad69.purchase_reconciliation116a where correction_id=p_correction;
 if existing.disposition<>p_disposition or existing.evidence<>proof then raise exception 'This correction already has a reconciliation outcome' using errcode='23505';end if;
 return jsonb_build_object('id',p_correction,'disposition',existing.disposition);
end $$;
revoke all on function ironclad69.purchase_revision116a(uuid),ironclad69.purchase_plan116a(uuid,jsonb,jsonb),
 public.ironclad116a_purchase_read(uuid),public.ironclad116a_purchase_edit(uuid,uuid,jsonb,text),public.ironclad116a_reconcile(uuid,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.ironclad116a_purchase_read(uuid),public.ironclad116a_purchase_edit(uuid,uuid,jsonb,text),public.ironclad116a_reconcile(uuid,text,text) to authenticated;
create function public.ironclad116a_purchase_summary(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform ironclad69.actor();
 if cardinality(p_ids)>25 then raise exception 'Select at most 25 purchases';end if;
 return (select coalesce(jsonb_object_agg(p.id,jsonb_build_object(
  'components',(select jsonb_agg(c.name order by l.seq) from ironclad69.purchase_lines l join public.components c on c.id=l.component_id where l.po_id=p.id),
  'componentCost',(select sum(l.merchandise_minor) from ironclad69.purchase_lines l where l.po_id=p.id),
  'charges',p.charges
  )),'{}') from ironclad69.purchase_orders p where p.id=any(p_ids));
end $$;
revoke all on function public.ironclad116a_purchase_summary(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.ironclad116a_purchase_summary(uuid[]) to authenticated;
commit;
