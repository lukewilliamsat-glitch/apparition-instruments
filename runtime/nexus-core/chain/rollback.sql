begin;
do $guard$
declare src text:=pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
before_block text:=$before$ costs:=quartermaster79.nexus_fulfilment(o);
 problems:=problems||array(select jsonb_array_elements_text(costs->'issues'));
$before$;
after_block text:=$after$ select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Unexpected dependency: eclipse_finance.nexus_b1_row(public.orders)';end if;
 execute replace(src,before_block,after_block);
end $guard$;
drop function quartermaster79.nexus_fulfilment(public.orders);
commit;
