-- Exact live definition for recovery review only.
CREATE OR REPLACE FUNCTION marketplace116a.import_reviewed(p_actor uuid, p_env text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare mini constant text:='AI-Pot-SS-AlphaMini-A500K'; item_qty bigint; evidence_qty bigint; outcome jsonb; request jsonb:=p_data->'order';
begin
 select coalesce(sum((x->>'quantity')::bigint),0) into item_qty from jsonb_array_elements(request->'items') x where x->>'productId'=mini;
 if item_qty>0 then
  select coalesce(sum((x->>'qty')::bigint),0) into evidence_qty from jsonb_array_elements(p_data->'evidence') x
   where x->>'listing'='128091459184' and upper(x->>'sku')='AI-POT-ALPHA-A500K-MINI-S01' and x#>>'{mapping,id}'=mini;
  if evidence_qty<>item_qty or request->>'channel'<>'EBAY' then
    raise exception 'Verified Alpha mini marketplace listing evidence is required';end if;
  insert into marketplace116a.alpha_context(transaction_id,actor,external_ref,request_id)
   values(pg_current_xact_id(),p_actor,request->>'externalReference',(request->>'requestId')::uuid);
 end if;
 outcome:=public.marketplace116_server(p_actor,p_env,'import',p_data);
 if outcome->>'duplicate'='false' and jsonb_typeof(p_data->'buyerKeys')='array' and jsonb_array_length(p_data->'buyerKeys')<=2 then
  insert into marketplace116a.buyer_links(order_id,identity_key) select (outcome->>'id')::uuid,x.value
   from jsonb_array_elements_text(p_data->'buyerKeys') x where x.value~'^[0-9a-f]{64}$' on conflict do nothing;
 end if;
 if item_qty>0 then delete from marketplace116a.alpha_context where transaction_id=pg_current_xact_id();end if;
 return outcome;
end $function$;
