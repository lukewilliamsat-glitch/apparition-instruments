-- Additive adapter over the existing deletion authority. Omit p_confirm to inspect only.
create function public.command_catalogue_review(p_component_id text, p_confirm jsonb default null)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $body$
declare
 selected_item record;
 links jsonb;
 signature jsonb;
 result jsonb;
begin
 if auth.uid() is null or not exists(select from public.admin_members where user_id=auth.uid()) then
  raise exception 'Catalogue administrator required' using errcode='42501';
 end if;
 if p_confirm is not null then
  perform 1 from public.components where id=p_component_id for update;
  perform 1 from public.inventory where component_id=p_component_id for update;
 end if;
 select c.id,c.name,c.sku,c.active,i.quantity,i.stock_unit into strict selected_item
  from public.components c join public.inventory i on i.component_id=c.id where c.id=p_component_id;
 signature:=to_jsonb(selected_item);
 -- BEGIN REFERENCES
 with refs(kind,label,key) as (
  select 'vault',s.id||' · '||s.name,s.id from specimen115b.association a join specimen115b.specimen s on s.id=a.specimen_id where a.component_id=p_component_id
  union all
  select 'assembly',a.name||' · '||r.reason,a.name from public.assemblies a join (
   select assembly_id,'Assembly parts' as reason from public.assembly_bom where component_id=p_component_id
   union all select assembly_id,'Permitted component' from public.kit_permitted_components where component_id=p_component_id
   union all select k.assembly_id,'Default · '||v.key from public.kit_definitions k,
     lateral jsonb_each_text(coalesce(k.defaults->'componentIds','{}'::jsonb)) v where v.value=p_component_id
   union all select k.assembly_id,'Potentiometer mapping' from public.kit_definitions k,
     lateral jsonb_array_elements(k.component_resolvers) r,lateral jsonb_array_elements(r->'mappings') m where m->>'componentId'=p_component_id
  ) r on r.assembly_id=a.id
  union all select 'bundle',r.name||' · '||r.state::text,r.id::text from coronation122b.rules r
   where r.data->'parts' @> jsonb_build_array(jsonb_build_object('componentId',p_component_id))
   or (r.data->'products') ? p_component_id or (r.data->'exclude') ? p_component_id or r.data->>'upgradeOf'=p_component_id
  union all select 'market','eBay '||listing::text||coalesce(' · '||sku,''),listing::text from marketplace116.catalogue where target=p_component_id
  union all select 'recipe',c.name||' · recipe v'||r.version::text,r.output_id from ironclad69.foundry_recipes r
   join public.components c on c.id=r.output_id where p_component_id in(r.output_id,r.capacitor,r.resistor)
  union all select 'purchase',coalesce(nullif(p.reference,''),p.id::text)||' · line '||l.seq,coalesce(nullif(p.reference,''),p.id::text)
   from ironclad69.purchase_lines l join ironclad69.purchase_orders p on p.id=l.po_id where l.component_id=p_component_id
  union all select 'supplier',s.name||coalesce(' · '||l.part_no,''),s.id::text from ironclad69.supplier_parts l join ironclad69.suppliers s on s.id=l.supplier_id where l.component_id=p_component_id
  union all select 'inventory','IRONCLAD stock tracking',component_id from ironclad69.tracking where component_id=p_component_id
  union all select 'movements','Stock movement · '||kind::text||' · '||id::text,component_id from ironclad69.movements where component_id=p_component_id
  union all select 'batches','Acquisition · '||coalesce(lot,'')||' · '||id::text,component_id from ironclad69.batches where component_id=p_component_id
  union all select 'sets','Matched set · '||id::text,component_id from ironclad69.sets where component_id=p_component_id
  union all select 'stocktakes','Stocktake · '||stocktake_id::text,component_id from ironclad69.stocktake_lines where component_id=p_component_id
  union all select 'measurement','Forge measurement · '||id::text,project_id::text from public.forge_measurements where component_id=p_component_id
  union all select 'order',coalesce(o.reference,r.order_id::text)||' · '||r.reason,r.order_id::text from (
    select order_id,'Cost snapshot' reason from ironclad69.cost_snapshots where component_id=p_component_id
    union all select order_id,'Constituent cost' from ironclad69.constituent_snapshots where component_id=p_component_id
    union all select order_id,'Reservation' from dominion79.hold_lines where component_id=p_component_id
    union all select order_id,'Allocation' from dominion79.provenance where component_id=p_component_id
    union all select order_id,'Pick event' from quartermaster79.pick_events where component_id=p_component_id
    union all select order_id,'Picking' from quartermaster79.pick_progress where component_id=p_component_id
    union all select id,'Order item' from public.orders o where
     o.items @> jsonb_build_array(jsonb_build_object('productId',p_component_id))
     or o.items @> jsonb_build_array(jsonb_build_object('snapshot',jsonb_build_object('id',p_component_id)))
     or jsonb_path_exists(o.items,'$.**.componentId ? (@ == $id)',jsonb_build_object('id',p_component_id))
   ) r left join public.orders o on o.id=r.order_id
 )
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'label',label,'key',key) order by kind,label,key),'[]'::jsonb)
 into links from (select distinct kind,label,key from refs) q;
 -- END REFERENCES
 if p_confirm is not null then
  if signature is distinct from p_confirm or selected_item.quantity is distinct from 0 or links<>'[]'::jsonb then
   raise exception 'Stock, identity or references changed. Review deletion again.' using errcode='40001';
  end if;
  result:=public.delete_unused_component(p_component_id);
  if result->>'deleted' is distinct from 'true' then raise exception 'Component retained. Recheck dependencies.';end if;
  return result;
 end if;
 return jsonb_build_object('record',signature,'links',links);
end $body$;
revoke all on function public.command_catalogue_review(text,jsonb) from public,anon,authenticated;
grant execute on function public.command_catalogue_review(text,jsonb) to authenticated;
