-- Extend synthetic finance fixture for exact scheduler/settings tests.
create table marketplace116.mapping(id uuid);
alter table marketplace116.automation add column minutes integer not null default 60,add column revision integer not null default 1,add column next_due timestamptz,add column last_error text,add column failures integer not null default 0;
alter table marketplace116a.jobs alter column id set default gen_random_uuid(),add column due_at timestamptz,add column finished_at timestamptz,add column code text,add unique(operation,due_at);
delete from marketplace116a.jobs;
delete from marketplace116a.capabilities;
update marketplace116.automation set enabled=false;
insert into marketplace116.automation(operation,enabled) values('Listing stock',false);
