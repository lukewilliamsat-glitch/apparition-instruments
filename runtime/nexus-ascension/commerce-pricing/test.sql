do $$
declare items jsonb:='[{"type":"component","productId":"cap","sku":"CAP-01","quantity":3,"unitPrice":399,"currency":"GBP","snapshot":{"componentId":"cap"}}]';
 quote jsonb; request jsonb; v jsonb; oid uuid; prior jsonb; qid text; original bigint;
begin
 quote:=coronation122b.quote(items,null);
 assert quote->>'originalMinor'='1197' and quote->>'discountMinor'='120' and quote->>'subtotalMinor'='1077';
 assert (select sum((x->>'lineTotal')::bigint) from jsonb_array_elements(quote->'items') x)=1077;
 qid:=coronation122b.fingerprint(quote);
 assert qid=coronation122b.fingerprint(coronation122b.quote(items,null));
 request:=jsonb_build_object('requestId','11000000-1111-4111-8111-000000000010','items',items,'quoteId',qid,'deliveryMethod','letter','expectedDeliveryPence',91,'ownerUserId',null);
 v:=public.coronation122b_checkout(request,'guest:checkout',2000000000);oid:=(v->>'id')::uuid;
 assert v->>'totalPence'='1168';
 select to_jsonb(o) into prior from public.orders o where id=oid;
 -- Price changes affect new quotes only; existing checkout retry remains frozen.
 update public.components set sale_price=499 where id='cap';
 begin perform coronation122b.quote(items,null);raise exception 'stale catalogue price accepted';exception when raise_exception then if sqlerrm<>'Catalogue price changed' then raise;end if;end;
 v:=public.coronation122b_checkout(request,'guest:checkout',2000000000);assert v->>'id'=oid::text and v->>'totalPence'='1168';
 assert (select to_jsonb(o)=prior from public.orders o where id=oid);
 begin perform public.coronation122b_checkout(request||'{"expectedDeliveryPence":92}'::jsonb,'guest:checkout',2000000000);raise exception 'altered request accepted';exception when raise_exception then if sqlerrm<>'Checkout request differs from the saved order' then raise;end if;end;
 update coronation122b.checkout_quotes set discount_minor=121 where order_id=oid;
 begin perform public.coronation122b_checkout(request,'guest:checkout',2000000000);raise exception 'inconsistent quote accepted';exception when sqlstate 'PT409' then null;end;
 update coronation122b.checkout_quotes set discount_minor=120 where order_id=oid;
 update public.orders o set items=jsonb_set(o.items,'{0,lineTotal}','999'::jsonb) where id=oid;
 begin perform public.coronation122b_checkout(request,'guest:checkout',2000000000);raise exception 'inconsistent line accepted';exception when sqlstate 'PT409' then null;end;
 update public.orders set items=prior->'items' where id=oid;
 v:=public.coronation122b_checkout(request,'guest:checkout',2000000000);assert v->>'totalPence'='1168';
 assert (select count(*)=1 from public.orders);
 assert not has_function_privilege('authenticated','coronation122b.nexus_validate_saved_quote(uuid,text)','execute');
end $$;
select 'COMMERCE pricing actual percent allocation, stale catalogue, frozen retry, quote and line conflicts, private helper ACL passed' result;
