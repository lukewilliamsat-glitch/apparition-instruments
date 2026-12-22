CREATE OR REPLACE FUNCTION overseer_delivery.resolve(subtotal bigint, items jsonb, requested text)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare options jsonb; cost bigint;
begin
 options:=public.overseer_delivery_options(subtotal,items);
 if requested is null then return (options#>>'{0,price}')::bigint; end if;
 select (m->>'price')::bigint into cost from jsonb_array_elements(options) m where m->>'id'=requested;
 if cost is null then raise exception 'Selected UK shipping method is unavailable' using errcode='22023'; end if;
 return cost;
end $function$
