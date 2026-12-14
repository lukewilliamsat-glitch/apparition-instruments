begin;

create function quartermaster79.nexus_fulfilment(o public.orders) returns jsonb language plpgsql stable set search_path='' as $private$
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
end $private$;
revoke all on function quartermaster79.nexus_fulfilment(public.orders) from public,anon,authenticated,service_role;
do $guard$
declare src text:=pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
before_block text:=$before$ select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
$before$;
after_block text:=$after$ costs:=quartermaster79.nexus_fulfilment(o);
 problems:=problems||array(select jsonb_array_elements_text(costs->'issues'));
$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Unexpected dependency: eclipse_finance.nexus_b1_row(public.orders)';end if;
 execute replace(src,before_block,after_block);
end $guard$;
commit;
