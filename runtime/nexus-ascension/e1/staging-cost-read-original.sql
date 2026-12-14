CREATE OR REPLACE FUNCTION public.ironclad69_cost_read(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid:=ironclad69.actor();outcome jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into outcome from(
  select line_index,component_id,batch_id,quantity,batch_total_minor,batch_quantity,line_cost_minor,basis,evidence from ironclad69.cost_snapshots
   where order_id=p_order order by line_index limit 100) x;
 return outcome;
end $function$;
