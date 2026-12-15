-- Review only; no hosted installation authorized by this file.
CREATE OR REPLACE FUNCTION marketplace116a.import_reviewed(p_actor uuid, p_env text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare mini constant text:='AI-Pot-SS-AlphaMini-A500K'; item_qty bigint; evidence_qty bigint; outcome jsonb; keyset text[]; request jsonb:=p_data->'order';
begin
 if p_env is distinct from 'production' then
  raise exception 'Verified production seller required' using errcode='42501';
 end if;
 if jsonb_typeof(p_data->'buyerKeys') is distinct from 'array' then
  raise exception 'Verified buyer identity required' using errcode='22023';
 end if;
 if jsonb_array_length(p_data->'buyerKeys') not between 1 and 3 or
    exists(select 1 from jsonb_array_elements(p_data->'buyerKeys') k where jsonb_typeof(k) is distinct from 'string' or (k#>>'{}') !~ '^[a-f0-9]{64}((x->>'quantity')::bigint),0) into item_qty from jsonb_array_elements(request->'items') x where x->>'productId'=mini;
 if item_qty>0 then
  select coalesce(sum((x->>'qty')::bigint),0) into evidence_qty from jsonb_array_elements(p_data->'evidence') x
   where x->>'listing'='128091459184' and upper(x->>'sku')='AI-POT-ALPHA-A500K-MINI-S01' and x#>>'{mapping,id}'=mini;
  if evidence_qty<>item_qty or request->>'channel'<>'EBAY' then
    raise exception 'Verified Alpha mini marketplace listing evidence is required';end if;
  insert into marketplace116a.alpha_context(transaction_id,actor,external_ref,request_id)
   values(pg_current_xact_id(),p_actor,request->>'externalReference',(request->>'requestId')::uuid);
 end if;
 outcome:=public.marketplace116_server(p_actor,p_env,'import',p_data);
 if outcome->>'duplicate'='false' then
  insert into marketplace116a.buyer_links(order_id,identity_key)
   select (outcome->>'id')::uuid,k from unnest(keyset) k on conflict do nothing;
  if (select count(*) from marketplace116a.buyer_links b where b.order_id=(outcome->>'id')::uuid and b.identity_key=any(keyset))<>cardinality(keyset) then
   raise exception 'Buyer identity persistence failed';
  end if;
 end if;
 if item_qty>0 then delete from marketplace116a.alpha_context where transaction_id=pg_current_xact_id();end if;
 return outcome;
end $function$;
) then
  raise exception 'Verified buyer identity required' using errcode='22023';
 end if;
 select array_agg(distinct value order by value) into keyset from jsonb_array_elements_text(p_data->'buyerKeys');
 if cardinality(keyset)<>jsonb_array_length(p_data->'buyerKeys') then
  raise exception 'Duplicate buyer identity evidence' using errcode='22023';
 end if;
 lock table marketplace116a.privacy_events in share row exclusive mode;
 if exists(select 1 from marketplace116a.privacy_events e where e.identity_keys && keyset) then
  raise exception 'Review the account privacy case before importing this order' using errcode='22023';
 end if;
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
