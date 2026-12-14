-- Connect the existing command evidence RPC to Chain's shared fulfilment read contract.
-- Preserve existing acquisition keys and manual/saved documents. Conflicts cannot offer a new confirmed packing/postage amount.
do $guard$
declare src text:=pg_get_functiondef('public.command63_financial_evidence(uuid)'::regprocedure);
 a text;b text;
begin
 a:='result jsonb; acquisition_rows jsonb; estimate_rows jsonb;';
 b:='result jsonb; acquisition_rows jsonb; estimate_rows jsonb; fulfilment jsonb;';
 if array_length(string_to_array(src,a),1)<>2 then raise exception 'Chain reader declaration drift';end if;
 src:=replace(src,a,b);
 a:=$old$ select * into k from quartermaster79.packing where order_id=p_order_id and state='packed';
 select * into p from quartermaster79.postage_evidence where order_id=p_order_id;
 select * into h from quartermaster79.historical_packaging where order_id=p_order_id;$old$;
 b:=$new$ fulfilment:=quartermaster79.nexus_fulfilment(o);$new$;
 if array_length(string_to_array(src,a),1)<>2 then raise exception 'Chain reader source drift';end if;
 src:=replace(src,a,b);
 a:=$old$  'packaging',case when k.actual_material_minor is not null then jsonb_build_object('minor',k.actual_material_minor,'state','confirmed',
    'source','QUARTERMASTER packing '||k.order_id||' batch '||k.purchase_id)
   when h.packaging_minor is not null then jsonb_build_object('minor',h.packaging_minor,'state',h.cost_state,
     'source','QUARTERMASTER historical packaging '||h.order_id) else null end,
  'shipping',case when p.minor is not null then jsonb_build_object('minor',p.minor,'state','confirmed','source','QUARTERMASTER postage '||p.id)
   when h.postage_minor is not null then jsonb_build_object('minor',h.postage_minor,'state','confirmed',
     'source','QUARTERMASTER historical postage '||h.order_id) else null end);$old$;
 b:=$new$  'packaging',case when fulfilment->'issues'='[]'::jsonb then fulfilment->'packaging' end,
  'shipping',case when fulfilment->'issues'='[]'::jsonb then fulfilment->'shipping' end,
  'fulfilmentRevision',fulfilment->'revision','fulfilmentIssues',fulfilment->'issues');$new$;
 if array_length(string_to_array(src,a),1)<>2 then raise exception 'Chain reader projection drift';end if;
 execute replace(src,a,b);
end $guard$;
