begin;
set local lock_timeout='3s';
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.ironclad116a_purchase_edit(uuid,uuid,jsonb,text)'::regprocedure)<>'c20b7bdb96153ab838826013ae4a8fea'
 or (select md5(prosrc) from pg_proc where oid='ironclad69.purchase_plan116a(uuid,jsonb,jsonb)'::regprocedure)<>'c64712ad6faf80087d115de48fd3d8e8'
 then raise exception 'Review upstream procurement changes';end if;
end$$;
CREATE OR REPLACE FUNCTION public.ironclad116a_purchase_edit(p_purchase uuid, p_request uuid, p_edit jsonb, p_preview text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare actor uuid:=ironclad69.actor(); prior jsonb; plan jsonb; head jsonb; item jsonb; batch jsonb; reason text; token text; h text;
 removed uuid[]:='{}'; released jsonb:='[]'; links jsonb; original jsonb; edited jsonb; target jsonb;
 voiding boolean:=coalesce(p_edit->>'operation'='void',false);
 released_cost numeric:=0; remaining_cost numeric:=0; used bigint:=0; linked bigint; row_item record;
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
 if prior#>>'{header,state}'='cancelled' or p_edit->'revision' is distinct from prior#>'{header,revision}' then
   raise exception 'Reload the current purchase' using errcode='40001';
 end if;
 original:=prior;
 edited:=p_edit;
 if voiding then
   edited:=jsonb_set(edited,'{lines}','[]');
 elsif jsonb_typeof(edited->'lines') is distinct from 'array' then raise exception 'Check purchase lines';
 end if;
 if p_request is not null then
   perform 1 from ironclad69.batches b join ironclad69.purchase_lines l on b.line_id=l.id
    where l.po_id=p_purchase order by b.id for update of b;
 end if;
 -- Release only affected receipt links. All physical units stay on the same stock item.
 for item in select value from jsonb_array_elements(prior->'lines') loop
   select x into target from jsonb_array_elements(edited->'lines') x where (x->>'lineId')::uuid=(item->>'id')::uuid;
   if (item->>'received')::int=0 or (target is not null and target->>'componentId'=item->>'component_id'
      and (target->>'quantity')::int >= (item->>'received')::int and target->'release' is distinct from 'true'::jsonb) then continue; end if;
   if p_edit->>'stock' is distinct from 'keep' then raise exception 'Select Keep physical counts before releasing receipts'; end if;
   removed:=array_append(removed,(item->>'id')::uuid);
   linked:=0;
   for row_item in select b.* from ironclad69.batches b where b.line_id=(item->>'id')::uuid order by b.id loop
     if row_item.origin<>'receipt' or row_item.component_id<>item->>'component_id' or row_item.cost_minor is null
       or not exists(select from ironclad69.receipts r where r.id=row_item.receipt_id and r.po_id=p_purchase)
       or exists(select from ironclad69.foundry_runs f where f.batch_id=row_item.id)
       or exists(select from ironclad69.opening_evidence e where e.batch_id=row_item.id)
       then raise exception 'Review conflicting receipt evidence first'; end if;
     links:=coalesce(links,'[]')||jsonb_build_array(to_jsonb(row_item));
     linked:=linked+row_item.quantity;
     used:=used+row_item.quantity-row_item.remaining;
     released_cost:=released_cost+row_item.cost_minor;
     remaining_cost:=remaining_cost+row_item.cost_minor::numeric*row_item.remaining/row_item.quantity;
   end loop;
   if linked<>(item->>'received')::int then raise exception 'Receipt coverage differs from purchased stock';end if;
   released:=released||jsonb_build_array(jsonb_build_object('from',item->>'name','units',linked,
     'to',(select c.name from public.components c where c.id=target->>'componentId')));
 end loop;
 if cardinality(removed)>0 then
   prior:=jsonb_set(prior,'{lines}',coalesce((select jsonb_agg(x order by ord) from jsonb_array_elements(prior->'lines') with ordinality a(x,ord)
    where not ((x->>'id')::uuid=any(removed))),'[]'));
   edited:=jsonb_set(edited,'{lines}',coalesce((select jsonb_agg(case when (x->>'lineId')::uuid=any(removed) then x-'lineId' else x end order by ord)
    from jsonb_array_elements(edited->'lines') with ordinality a(x,ord)),'[]'));
   if exists(select 1 from jsonb_array_elements(p_edit->'lines') x where nullif(x->>'lineId','') is not null group by (x->>'lineId')::uuid having count(*)>1)
     then raise exception 'Duplicate purchase line';end if;
 end if;
 if voiding then
   if p_edit->>'stock' is distinct from 'keep' then raise exception 'Confirm stock treatment';end if;
   plan:=jsonb_build_object('header',(prior->'header')||'{"state":"cancelled","charges":{}}'::jsonb,'lines','[]'::jsonb,
     'payment',null,'impact','{"totalMinor":0,"invoiceMinor":0,"receivedUnits":0,"consumedUnits":0,"receivedDeltaMinor":0,"remainingDeltaMinor":0,"consumedDeltaMinor":0,"batches":[]}'::jsonb);
 else
   plan:=ironclad69.purchase_plan116a(p_purchase,edited,prior);
   if (plan#>>'{impact,receivedUnits}')::int=0 and prior#>>'{header,state}' in ('received','partial') then
     plan:=jsonb_set(plan,'{header,state}','"ordered"');
   end if;
 end if;
 prior:=original;
 plan:=jsonb_set(plan,'{impact}',(plan->'impact')||jsonb_build_object(
  'released',released,'voided',voiding,'stock','keep',
  'consumedUnits',(plan#>>'{impact,consumedUnits}')::bigint+used,
  'receivedDeltaMinor',(plan#>>'{impact,receivedDeltaMinor}')::numeric-released_cost,
  'remainingDeltaMinor',(plan#>>'{impact,remainingDeltaMinor}')::numeric-round(remaining_cost),
  'consumedDeltaMinor',(plan#>>'{impact,consumedDeltaMinor}')::numeric-released_cost+round(remaining_cost)));
 head:=plan->'header';
 select coalesce(sum((x->>'merchandise_minor')::bigint+(x->>'allocation_minor')::bigint),0)
   into old_total from jsonb_array_elements(prior->'lines') x;
 token:=encode(sha256(convert_to(jsonb_build_array(p_purchase,p_edit,plan,links,prior-'history',actor)::text,'UTF8')),'hex');
 if p_request is null then
   return jsonb_build_object('preview',token,'previousTotalMinor',old_total)||(plan->'impact');
 end if;
 reason:=ironclad69.clean(p_edit->>'reason',3,300);
 if (voiding or cardinality(removed)>0 or (plan#>>'{impact,receivedUnits}')::int>0 or p_edit ? 'stock') and p_preview is distinct from token then
   raise exception 'Purchase or receipt stock changed. Review the financial impact again.' using errcode='40001';
 end if;
 if cardinality(removed)>0 then
   for row_item in select distinct l.component_id,i.quantity from ironclad69.purchase_lines l join public.inventory i on i.component_id=l.component_id where l.id=any(removed) loop
     if (ironclad69.weighted_pool(row_item.component_id)->>'units')::bigint<>row_item.quantity then raise exception 'Reconcile physical stock first'; end if;
     update ironclad69.tracking set revision=revision+1 where component_id=row_item.component_id;
     if not found then raise exception 'Missing stock tracking';end if;
     insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
       values(row_item.component_id,'purchase_unlink',row_item.quantity,0,row_item.quantity,reason,actor,p_request);
   end loop;
   update ironclad69.batches set origin='adjustment',receipt_id=null,line_id=null,cost_minor=null,cost_evidence_date=null,
     evidence='Correction '||p_request where line_id=any(removed);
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
 values(p_request,p_purchase,actor,reason,clock_timestamp(),h,(prior-'history')||jsonb_build_object('releasedBatches',links),
   ((ironclad69.purchase_revision116a(p_purchase)-'history')||jsonb_build_object('payment',plan->'payment')),plan->'impact',receipt);
 return receipt;
end $function$
;
commit;
