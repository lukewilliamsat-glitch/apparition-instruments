CREATE OR REPLACE FUNCTION overseer_delivery.quote(c jsonb, subtotal bigint, items jsonb, at_time timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare units bigint; required_price bigint; result jsonb; free boolean;
begin
 if c is null then raise exception 'UK shipping is unavailable' using errcode='22023'; end if;
 if subtotal is null or subtotal not between 0 and 1000000000 or jsonb_typeof(items) is distinct from 'array'
   or jsonb_array_length(items)>60 or octet_length(items::text)>800000 then
   raise exception 'Invalid delivery basket' using errcode='22023';
 end if;
 if exists(select from jsonb_array_elements(items) i where coalesce(i->>'productId','') !~ '^[A-Za-z0-9_-]{1,120}$'
    or coalesce(i->>'quantity','') !~ '^[1-9][0-9]{0,2}$') then
   raise exception 'Invalid product or quantity' using errcode='22023'; end if;
 select coalesce(sum((i->>'quantity')::int),0) into units from jsonb_array_elements(items) i;
 select max((r->>'price')::int) into required_price from jsonb_array_elements(c->'overrides') r
 where (select coalesce(sum((i->>'quantity')::int),0) from jsonb_array_elements(items) i where i->>'productId'=r->>'productId') >= (r->>'minUnits')::int;
 free:=((c->>'freeEnabled')::boolean and subtotal>=(c->>'freeThreshold')::int)
  or coalesce(at_time >= (c#>>'{promo,start}')::timestamptz and at_time < (c#>>'{promo,end}')::timestamptz,false);
 select jsonb_agg(jsonb_build_object('id',m->>'id','name',m->>'name','description',m->>'description',
  'dispatchDays',m->'dispatchDays','deliveryDays',m->'deliveryDays',
  'price',greatest(coalesce(required_price,0),case when free and n=1 then 0 else (m->>'price')::int end)) order by n)
 into result from jsonb_array_elements(c->'methods') with ordinality x(m,n)
 where subtotal >= (m->>'minOrder')::int and units >= (m->>'minUnits')::int;
 return result;
end $function$
