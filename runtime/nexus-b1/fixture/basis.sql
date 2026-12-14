CREATE OR REPLACE FUNCTION public.command63_finance_basis(p_order orders)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
 select encode(sha256(convert_to(jsonb_build_object('items',p_order.items,'currency',p_order.currency,'subtotal',p_order.subtotal_pence,'delivery',p_order.delivery_pence,'total',p_order.total_pence,'channel',p_order.sales_channel,'payment',p_order.payment_status,'refund',p_order.refunded_pence,'refund_at',p_order.latest_refund_at)::text,'UTF8')),'hex');
$function$

