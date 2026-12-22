-- Disposable regression dependency only. Use the real fulfilment resolver.
do $$begin if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;end$$;
alter table quartermaster79.packing add column purchase_id uuid, add column tracking text;
alter table quartermaster79.postage_evidence add column minor bigint, add column id uuid default gen_random_uuid();
CREATE OR REPLACE FUNCTION quartermaster79.nexus_fulfilment(o orders)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 problems text[]:='{}';
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';

begin
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
 if (pack.actual_material_minor is not null and hist.packaging_minor is not null and pack.actual_material_minor<>hist.packaging_minor)
   or (post.minor is not null and hist.postage_minor is not null and post.minor<>hist.postage_minor) then
   problems:=array_append(problems,'Conflicting QUARTERMASTER sources');
 end if;
 return costs||jsonb_build_object('orderId',o.id,'issues',problems,'orderStatus',o.status,
  'payment',o.payment_status,'trackingRecorded',nullif(trim(pack.tracking),'') is not null,
  'revision',encode(sha256(convert_to(jsonb_build_array(o.id,o.status,o.payment_status,o.refunded_pence,
    to_jsonb(pack),to_jsonb(post),to_jsonb(hist))::text,'UTF8')),'hex'));
end $function$
;
