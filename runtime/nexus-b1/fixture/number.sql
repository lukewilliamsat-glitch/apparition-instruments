CREATE OR REPLACE FUNCTION public.command63_finance_number(p_value jsonb, p_nullable boolean DEFAULT false, p_signed boolean DEFAULT false, p_micro boolean DEFAULT false)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare v numeric; ceiling numeric:=case when p_micro then 100000000000000 else 1000000000000 end;
begin
 if p_value is null or p_value='null'::jsonb then if p_nullable then return null;end if;raise exception 'Financial amount is required' using errcode='22023';end if;
 if jsonb_typeof(p_value)<>'number' or (p_value#>>'{}')!~'^-?[0-9]+$' then raise exception 'Financial amounts require integer minor units' using errcode='22023';end if;
 v:=(p_value#>>'{}')::numeric;
 if v>ceiling or v<(case when p_signed then -ceiling else 0 end) then raise exception 'Financial amount outside supported range' using errcode='22023';end if;
 return v::bigint;
end;$function$

