CREATE OR REPLACE FUNCTION public.command63_finance_actor()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare actor uuid:=auth.uid();begin if actor is null or not exists(select 1 from public.admin_members m where m.user_id=actor) then raise exception 'Admin membership required' using errcode='42501';end if;return actor;end;$function$

