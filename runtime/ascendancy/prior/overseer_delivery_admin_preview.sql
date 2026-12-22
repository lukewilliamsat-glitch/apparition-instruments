CREATE OR REPLACE FUNCTION public.overseer_delivery_admin_preview(p_config jsonb, p_subtotal bigint, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform overseer_delivery.admin();
 perform overseer_delivery.validate(p_config);
 return overseer_delivery.quote(p_config,p_subtotal,p_items,statement_timestamp());
end $function$
