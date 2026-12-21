begin;
CREATE OR REPLACE FUNCTION public.ironclad116a_purchase_edit(p_purchase uuid, p_request uuid, p_edit jsonb, p_preview text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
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
end $function$
;
commit;
