CREATE OR REPLACE FUNCTION public.command63_finance_keys(p_object jsonb, p_allowed text[])
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
 if jsonb_typeof(p_object) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_object) k where not(k=any(p_allowed))) then
  raise exception 'Unsupported financial object or field' using errcode='22023';
 end if;
end;$function$

