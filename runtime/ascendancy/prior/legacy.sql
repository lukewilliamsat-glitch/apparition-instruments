CREATE OR REPLACE FUNCTION overseer_delivery.legacy()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('methods',jsonb_build_array(jsonb_build_object('id','standard','name','UK Delivery',
 'description','Standard UK delivery','price',standard_delivery_pence,'dispatchDays',null,'deliveryDays',null,'minOrder',0,'minUnits',0)),
 'freeEnabled',true,'freeThreshold',free_delivery_threshold_pence,'overrides','[]'::jsonb,'promo',null)
 from public.commerce_shipping where country='GB';
$function$
