-- Synthetic database only. Exact production definitions loaded separately.
create schema ironclad69;
create schema dominion79;
create table public.components(id text primary key,sku text);
create table public.assemblies(id text primary key,sku text);
create table public.inventory(component_id text primary key,quantity bigint);
create table public.orders(id uuid primary key,items jsonb,currency text,payment_status text,fulfillment_applied_at timestamptz);
create table ironclad69.batches(id uuid primary key,component_id text,origin text,quantity bigint,remaining bigint,cost_minor bigint,receipt_id uuid,line_id uuid,evidence text,cost_evidence_date date);
create table ironclad69.receipts(id uuid primary key,po_id uuid);
create table ironclad69.purchase_orders(id uuid primary key,state text);
create table ironclad69.purchase_lines(id uuid primary key,po_id uuid,component_id text,quantity bigint,received bigint);
create table ironclad69.opening_evidence(batch_id uuid primary key,total_minor bigint,effective_date date,evidence text);
create table ironclad69.pool_before_change(transaction_id xid8,component_id text,pool jsonb,primary key(transaction_id,component_id));
create table ironclad69.order_average_cost(order_id uuid primary key,items_hash bytea,costs jsonb);
create table dominion79.holds(order_id uuid primary key,state text);
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[]);
create table dominion79.provenance(order_id uuid,component_id text,quantity bigint);
create table dominion79.active_units(unit_id uuid,order_id uuid);
create table ironclad69.measurements(id uuid,batch_id uuid,quality text);
create table ironclad69.set_members(unit_id uuid,set_id uuid,active boolean);
create table ironclad69.sets(id uuid,component_id text,state text);
-- Fixture shim for unrelated reservation dependency. Real reservation/settlement tests are separate.
create function dominion79.unavailable(text) returns bigint language sql stable as $$select 0::bigint$$;
insert into public.components values ('cap','CAP'),('pot','POT'),('partial','PARTIAL'),('unreconciled','UNRECONCILED'),('material','MATERIAL'),('orphan','ORPHAN'),('zero','ZERO');
insert into public.assemblies values ('kit','KIT');
insert into public.inventory values ('cap',10),('pot',4),('partial',10),('unreconciled',2),('material',2),('orphan',2),('zero',2);
insert into ironclad69.purchase_orders values ('10000000-0000-0000-0000-000000000001','received');
insert into ironclad69.receipts values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
insert into ironclad69.purchase_lines values ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','cap',10,10);
insert into ironclad69.batches values
 ('40000000-0000-0000-0000-000000000001','cap','receipt',10,5,200,'20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',null,null),
 ('40000000-0000-0000-0000-000000000002','cap','opening',5,5,200,null,null,'Invoice landed acquisition','2026-12-01'),
 ('40000000-0000-0000-0000-000000000003','pot','opening',4,4,200,null,null,'Invoice landed acquisition','2026-12-01'),
 ('40000000-0000-0000-0000-000000000004','partial','opening',4,4,80,null,null,'Invoice landed acquisition','2026-12-01'),
 ('40000000-0000-0000-0000-000000000005','partial','opening',6,6,null,null,null,null,null),
 ('40000000-0000-0000-0000-000000000006','unreconciled','opening',1,1,10,null,null,'Invoice landed acquisition','2026-12-01'),
 ('40000000-0000-0000-0000-000000000007','material','opening',2,2,20,null,null,'Material only invoice','2026-12-01'),
 ('40000000-0000-0000-0000-000000000008','orphan','receipt',2,2,20,null,null,null,null),
 ('40000000-0000-0000-0000-000000000009','zero','opening',2,2,0,null,null,'Documented no acquisition cost','2026-12-01');
insert into ironclad69.opening_evidence
select id,cost_minor,cost_evidence_date,evidence from ironclad69.batches where origin='opening' and cost_minor is not null;
