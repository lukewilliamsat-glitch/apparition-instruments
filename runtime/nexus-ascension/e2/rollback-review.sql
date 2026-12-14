-- Fixture-only rollback; never install on a hosted database.
begin;
do $$begin if current_database()<>'nexus_fixture' then raise exception 'fixture only';end if;end$$;
drop trigger immutable on ironclad69.constituent_snapshots;
drop function public.ironclad69_cost_read(uuid);
drop function ironclad69.average_order_lines(jsonb,xid8,boolean);
drop function ironclad69.constituent_projection(jsonb,jsonb);
drop function ironclad69.weighted_pool(text);
drop function ironclad69.constituent_immutable();
drop table ironclad69.constituent_snapshots,ironclad69.order_average_cost,ironclad69.pool_before_change,quartermaster79.historical_packaging,marketplace116.link,marketplace116a.buyer_links,marketplace116a.order_archive,watchtower_b.test_orders;
drop schema marketplace116,marketplace116a,watchtower_b;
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

commit;
