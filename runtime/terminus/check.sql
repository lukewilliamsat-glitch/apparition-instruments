do $check$
begin
 assert not exists (select * from public.inventory except select * from before_inventory);
 assert not exists (select * from before_inventory except select * from public.inventory);
 assert not exists (select * from before_batches except select * from ironclad69.batches);
 assert not exists (select * from before_tracking except select * from ironclad69.tracking);
 assert not exists (select * from before_movements except select * from ironclad69.movements);
 assert (select count(*)=2 from ironclad69.tracking);
 assert (select count(*)=1 from ironclad69.batches where component_id='old' and origin='opening' and quantity=7 and remaining=7 and cost_minor is null);
 assert (select count(*)=1 from ironclad69.movements where component_id='old' and kind='opening' and previous=0 and resulting=7 and actor is null);
 -- No public/authenticated calls through new trigger functions.
 assert not has_function_privilege('anon','ironclad69.terminus_before_stock()','EXECUTE');
 assert not has_function_privilege('authenticated','ironclad69.terminus_after_stock()','EXECUTE');
 assert not has_function_privilege('service_role','ironclad69.terminus_active_component()','EXECUTE');
 assert not has_function_privilege('authenticated','ironclad69.enrol(text)','EXECUTE');
end $check$;
-- Existing tracked sale, active zero becoming stocked, new item inserted,
-- archived and non-item unit unaffected until legitimately activated/converted.
update public.inventory set quantity=quantity-2 where component_id='old';
update public.inventory set quantity=quantity-1 where component_id='tracked';
update public.inventory set quantity=4 where component_id='zero';
update public.inventory set quantity=3 where component_id='zero';
insert into public.components values('new',true),('new-zero',true),('hidden',false);
insert into public.inventory(component_id,quantity,stock_unit) values ('new',6,'item'),('new-zero',0,'item'),('hidden',8,'item');
update public.inventory set quantity=2 where component_id='new-zero';
update public.inventory set quantity=3 where component_id='archived';
update public.inventory set quantity=9 where component_id='wire';
update public.components set active=true where id='archived';
update public.inventory set stock_unit='item' where component_id='wire';
-- Conflict-safe upsert and repeat changes must never double an opening.
insert into public.inventory(component_id,quantity,stock_unit) values ('new',6,'item') on conflict(component_id) do update set quantity=excluded.quantity,stock_unit=excluded.stock_unit;
do $check$
begin
 assert not exists(select from public.inventory i join public.components c on c.id=i.component_id
  where c.active and i.stock_unit='item' and i.quantity>0 and not exists(select from ironclad69.tracking t where t.component_id=i.component_id));
 assert not exists(select from ironclad69.tracking t join public.inventory i on i.component_id=t.component_id
 where i.quantity<>coalesce((select sum(b.remaining) from ironclad69.batches b where b.component_id=t.component_id),0));
 assert not exists(select from ironclad69.tracking t join public.inventory i on i.component_id=t.component_id
 where i.quantity<>coalesce((select sum(m.delta) from ironclad69.movements m where m.component_id=t.component_id),0));
 assert (select count(*)=1 from ironclad69.batches where component_id='new' and quantity=6 and cost_minor is null);
 assert (select count(*)=1 from ironclad69.batches where component_id='zero' and origin='adjustment' and quantity=4 and remaining=3 and cost_minor is null);
 assert (select count(*)=1 from ironclad69.batches where component_id='wire' and origin='opening' and quantity=9 and cost_minor is null);
 assert (select count(*)=1 from ironclad69.batches where component_id='archived' and origin='opening' and quantity=3 and cost_minor is null);
 assert not exists(select from ironclad69.tracking where component_id='hidden');
 assert (select cost_minor=500 and remaining=4 from ironclad69.batches where component_id='tracked');
 assert (select count(*)=1 from ironclad69.batches where cost_minor is not null);
 begin
  update public.inventory set stock_unit='metre' where component_id='wire';
  raise exception 'Tracked stock unit change was improperly allowed';
 exception when raise_exception then
  if sqlerrm<>'Tracked inventory must retain its stock unit' then raise;end if;
 end;
 assert (select stock_unit='item' from public.inventory where component_id='wire');
 assert md5(pg_get_functiondef('ironclad69.enrol(text)'::regprocedure))='06d42b4f1c959c05f0889aa2e6f9de0e';
 assert md5(pg_get_functiondef('ironclad69.track_inventory()'::regprocedure))='cc24756fc7bf6406fd3d676f486ab02a';
end $check$;
create table retained_batches as select * from ironclad69.batches;
create table retained_movements as select * from ironclad69.movements;
