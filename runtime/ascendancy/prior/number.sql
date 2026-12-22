CREATE OR REPLACE FUNCTION overseer_delivery.number(v jsonb, high integer)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
 if jsonb_typeof(v) is distinct from 'number' or v::text !~ '^[0-9]{1,10}$' or (v::text)::bigint>high then
  raise exception 'Enter a bounded whole number of pence, days or units' using errcode='22023';
 end if;
 return (v::text)::int;
end $function$
