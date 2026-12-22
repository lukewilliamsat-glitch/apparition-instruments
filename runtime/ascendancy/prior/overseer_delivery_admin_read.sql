CREATE OR REPLACE FUNCTION public.overseer_delivery_admin_read()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform overseer_delivery.admin();
 return (select jsonb_build_object('revision',revision,'active',active,'draft',draft,'legacy',overseer_delivery.legacy(),'history',
  coalesce((select jsonb_agg(to_jsonb(h) order by h.revision desc) from (select revision,action,changed_at from overseer_delivery.history order by revision desc limit 15) h),'[]'::jsonb))
 from overseer_delivery.settings where id);
end $function$
