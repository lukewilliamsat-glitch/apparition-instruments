-- TERMINUS: enrol authoritative positive item counts into the existing pool.
-- Reuses verified original enrol/track functions; no price or quantity changes.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $guard$
begin
 if md5(pg_get_functiondef('ironclad69.enrol(text)'::regprocedure)) <> '06d42b4f1c959c05f0889aa2e6f9de0e'
 or md5(pg_get_functiondef('ironclad69.track_inventory()'::regprocedure)) <> 'cc24756fc7bf6406fd3d676f486ab02a'
 or not exists(select from pg_trigger where tgrelid='public.inventory'::regclass and tgname='ironclad69_track' and tgenabled in ('O','A') and tgfoid='ironclad69.track_inventory()'::regprocedure)
 then raise exception 'Stock tracking baseline changed; re-review TERMINUS'; end if;
end $guard$;

-- Capture the old item count before the existing AFTER UPDATE records a delta.
-- Calling enrol before the stock write retains the original count and prevents
-- a first sale, receipt or manual adjustment silently escaping the pool.
create function ironclad69.terminus_before_stock() returns trigger
language plpgsql security definer set search_path='' as $body$
begin
 if old.stock_unit='item' and new.stock_unit='item'
 and (old.quantity>0 or new.quantity>0)
 and new.quantity is distinct from old.quantity
 and exists(select from public.components c where c.id=old.component_id and c.active)
 and not exists(select from ironclad69.tracking t where t.component_id=old.component_id) then
  perform ironclad69.enrol(old.component_id);
 end if;
 return new;
end $body$;
revoke all on function ironclad69.terminus_before_stock() from public,anon,authenticated,service_role;
create trigger ironclad69_terminus_before before update of quantity,stock_unit on public.inventory
 for each row execute function ironclad69.terminus_before_stock();

-- A newly created item or conversion from a non-item unit has no earlier
-- item-pool count. Record the authoritative current count as unknown cost.
create function ironclad69.terminus_after_stock() returns trigger
language plpgsql security definer set search_path='' as $body$
begin
 if new.stock_unit='item' and new.quantity>0
 and exists(select from public.components c where c.id=new.component_id and c.active)
 and not exists(select from ironclad69.tracking t where t.component_id=new.component_id) then
  perform ironclad69.enrol(new.component_id);
 end if;
 return new;
end $body$;
revoke all on function ironclad69.terminus_after_stock() from public,anon,authenticated,service_role;
-- Lexically follows ironclad69_track, preserving the original unit-conversion guard.
create trigger ironclad69_track_terminus_after after insert or update of stock_unit on public.inventory
 for each row execute function ironclad69.terminus_after_stock();

-- Reactivation with a pre-existing positive count also creates a new opening
-- pool if needed. Never modify an archived component or a tracked balance.
create function ironclad69.terminus_active_component() returns trigger
language plpgsql security definer set search_path='' as $body$
begin
 if new.active and not old.active and exists(select from public.inventory i
 where i.component_id=new.id and i.stock_unit='item' and i.quantity>0)
 and not exists(select from ironclad69.tracking t where t.component_id=new.id) then
  perform ironclad69.enrol(new.id);
 end if;
 return new;
end $body$;
revoke all on function ironclad69.terminus_active_component() from public,anon,authenticated,service_role;
create trigger ironclad69_terminus_active after update of active on public.components
 for each row execute function ironclad69.terminus_active_component();

-- Hold the existing quantity row during enrolment, in the existing stock
-- lock order. Enrol only active positive items; zero, archived and other
-- units remain untouched. No synthetic purchase, cost or stock adjustment.
do $backfill$
declare r record;
begin
 for r in select i.component_id from public.inventory i join public.components c on c.id=i.component_id
 where c.active and i.stock_unit='item' and i.quantity>0
 and not exists(select from ironclad69.tracking t where t.component_id=i.component_id)
 order by i.component_id for update of i
 loop perform ironclad69.enrol(r.component_id); end loop;
 if exists(select from public.inventory i join public.components c on c.id=i.component_id
 where c.active and i.stock_unit='item' and i.quantity>0
 and not exists(select from ironclad69.tracking t where t.component_id=i.component_id))
 then raise exception 'Active item coverage changed during enrolment';end if;
end $backfill$;
commit;
