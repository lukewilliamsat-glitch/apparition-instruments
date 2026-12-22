CREATE OR REPLACE FUNCTION public.overseer_delivery_options(p_subtotal bigint, p_items jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select overseer_delivery.quote(coalesce(s.active,overseer_delivery.legacy()),p_subtotal,p_items,statement_timestamp())
 from overseer_delivery.settings s where id;
$function$
