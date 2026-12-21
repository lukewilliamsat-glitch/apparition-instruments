-- Retain routine stock history separately from live components. No catalogue writes on install.
create table ironclad69.catalogue_deletion_log (
 id uuid primary key default gen_random_uuid(),
 removed_at timestamptz not null default now(),
 actor uuid not null,
 component_id text not null,
 record jsonb not null,
 stock_history jsonb not null
);
alter table ironclad69.catalogue_deletion_log enable row level security;
revoke all on table ironclad69.catalogue_deletion_log from public, anon, authenticated;

-- Additive adapter over the existing deletion authority. Omit p_confirm to inspect only.
create or replace function public.command_catalogue_review(p_component_id text, p_confirm jsonb default null)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $body$
declare
 selected_item record;
 links jsonb;
 signature jsonb;
 result jsonb;
 blockers jsonb;
 history jsonb;
 routine boolean;
 model record;
 observed text;
 state_id text;
begin
 if auth.uid() is null or not exists(select from public.admin_members where user_id=auth.uid()) then
  raise exception 'Catalogue administrator required' using errcode='42501';
 end if;
 if p_confirm is not null then
  -- Same ordering and revision protocol as the Vault assignment service.
  perform pg_advisory_xact_lock(hashtext('specimen115b-write'));
  perform 1 from public.components where id=p_component_id for update;
  perform 1 from public.inventory where component_id=p_component_id for update;
  perform 1 from ironclad69.tracking where component_id=p_component_id for update;
  perform 1 from ironclad69.batches where component_id=p_component_id order by id for update;
  perform 1 from ironclad69.movements where component_id=p_component_id order by id for update;
  perform 1 from specimen115b.association where component_id=p_component_id for update;
 end if;
 select c.id,c.name,c.sku,c.active,i.quantity,i.stock_unit,c.created_at,c.updated_at,i.updated_at as stock_updated_at into strict selected_item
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
 select specimen_id,revision,updated_at into model from specimen115b.association where component_id=p_component_id;

 -- Only fully depleted opening balances and manual adjustments with no cost,
 -- receipt, source document or measurement can leave live stock tracking.
 select not exists(
  select from ironclad69.batches b where b.component_id=p_component_id and (
   b.origin is null or b.origin not in ('opening','adjustment') or b.remaining is distinct from 0
   or b.cost_minor is not null or b.cost_evidence_date is not null or b.line_id is not null
   or b.receipt_id is not null or nullif(btrim(b.evidence),'') is not null
   or exists(select from ironclad69.opening_evidence e where e.batch_id=b.id)
   or exists(select from ironclad69.measurements m where m.batch_id=b.id)
   or exists(select from artificer120.sessions a where a.batch=b.id)
   or exists(select from ironclad69.foundry_runs f where f.batch_id=b.id)
   or exists(select from ironclad69.cost_snapshots x where x.batch_id=b.id)
   or exists(select from ironclad69.constituent_snapshots x where x.batch_id=b.id)
  )
 ) and not exists(
  select from ironclad69.movements m where m.component_id=p_component_id and
   (m.kind is null or m.kind not in ('opening','adjustment')
    or (m.source is not null and (m.kind<>'adjustment' or not exists(
     select from ironclad69.requests r where r.id=m.source and r.action='adjust'))))
 ) and not exists(select from ironclad69.stock_context where component_id=p_component_id)
 and coalesce((select sum(delta) from ironclad69.movements where component_id=p_component_id),0)=0
 into routine;

 select coalesce(jsonb_agg(x),'[]'::jsonb) into blockers from jsonb_array_elements(links) x
 where x->>'kind'<>'vault' and not (routine and x->>'kind' in ('inventory','batches','movements'));
 if not routine and blockers='[]'::jsonb then
  blockers:=jsonb_build_array(jsonb_build_object('kind','inventory','label','Stock history needs review','key',p_component_id));
 end if;
 select jsonb_build_object(
  'tracking',(select to_jsonb(t) from ironclad69.tracking t where t.component_id=p_component_id),
  'batches',coalesce((select jsonb_agg(to_jsonb(b) order by b.id) from ironclad69.batches b where b.component_id=p_component_id),'[]'::jsonb),
  'movements',coalesce((select jsonb_agg(to_jsonb(m) order by m.id) from ironclad69.movements m where m.component_id=p_component_id),'[]'::jsonb)
 ) into history;
 -- A new incarnation of a SKU, a price edit or a changed association invalidates the open dialog.
 select c.xmin::text into observed from public.components c where c.id=p_component_id;
 state_id:=encode(sha256(convert_to(jsonb_build_array(observed,signature,history,to_jsonb(model),links)::text,'UTF8')),'hex');
 signature:=signature||jsonb_build_object('version',state_id);

 if p_confirm is not null then
  if signature is distinct from p_confirm or selected_item.quantity is distinct from 0
     or not routine or blockers<>'[]'::jsonb then
   raise exception 'Stock, identity or references changed. Review deletion again.' using errcode='40001';
  end if;
  -- All cleanup, the stock journal and the existing deletion run in a single transaction.
  insert into ironclad69.catalogue_deletion_log(actor,component_id,record,stock_history)
   values(auth.uid(),p_component_id,signature||jsonb_build_object('specimen',model.specimen_id),history);
  if model.specimen_id is not null then
   perform public.specimen115b_write('associate',jsonb_build_object('items',jsonb_build_array(
    jsonb_build_object('component_id',p_component_id,'specimen_id',null,'revision',model.revision)
   )),gen_random_uuid());
  end if;
  delete from ironclad69.movements where component_id=p_component_id;
  delete from ironclad69.batches where component_id=p_component_id;
  delete from ironclad69.tracking where component_id=p_component_id;
  result:=public.delete_unused_component(p_component_id);
  if result->>'deleted' is distinct from 'true' or result->>'componentId' is distinct from p_component_id
    or exists(select from public.components where id=p_component_id)
    or exists(select from public.inventory where component_id=p_component_id) then
   raise exception 'Component retained. Recheck dependencies.';
  end if;
  return result;
 end if;
 -- Keep the old links list so earlier clients cannot detach a model without explaining it.
 return jsonb_build_object('record',signature,'links',links,'blockers',blockers,
  'cleanup',jsonb_build_object('specimen',model.specimen_id,
   'tracked',routine and history->'tracking'<>'null'::jsonb));
end $body$;
revoke all on function public.command_catalogue_review(text,jsonb) from public,anon,authenticated;
grant execute on function public.command_catalogue_review(text,jsonb) to authenticated;
