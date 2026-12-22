revoke all on function ironclad69.enrol(text),ironclad69.track_inventory() from public,anon,authenticated,service_role;
create trigger ironclad69_track after update of quantity,stock_unit on public.inventory
 for each row execute function ironclad69.track_inventory();
insert into public.components values('old',true),('tracked',true),('archived',false),('zero',true),('wire',true);
insert into public.inventory(component_id,quantity,stock_unit) values('old',7,'item'),('tracked',5,'item'),('archived',4,'item'),('zero',0,'item'),('wire',12,'metre');
select ironclad69.enrol('tracked');
-- Existing cost proof fixture. TERMINUS must not touch even one field.
update ironclad69.batches set cost_minor=500,evidence='Existing fixture evidence' where component_id='tracked';
create table before_inventory as select * from public.inventory;
create table before_tracking as select * from ironclad69.tracking;
create table before_batches as select * from ironclad69.batches;
create table before_movements as select * from ironclad69.movements;
