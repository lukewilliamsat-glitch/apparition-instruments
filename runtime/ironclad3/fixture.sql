-- Disposable CI database after Foundry fixture and storage.
alter table ironclad69.purchase_orders add primary key(id),add supplier_id uuid,add revision bigint,add reference text,add currency text,add method text,add charges jsonb,add evidence text,add notes text,add purchase_date date;
alter table ironclad69.purchase_lines add primary key(id),add seq int,add part_no text,add supplier_unit_minor bigint,add merchandise_minor bigint,add allocation_minor bigint,add unique(po_id,seq);
alter table ironclad69.batches add foreign key(line_id) references ironclad69.purchase_lines;
create table ironclad69.suppliers(id uuid,active boolean);
create table ironclad69.supplier_parts(supplier_id uuid,component_id text,part_no text);
create table ironclad69.purchase_correction116a(id uuid primary key,purchase_id uuid,actor uuid,reason text,changed_at timestamptz,request_hash text,before_values jsonb,after_values jsonb,impact jsonb,receipt jsonb);
create table ironclad69.purchase_reconciliation116a(correction_id uuid);
create table ironclad69.payment116(purchase_id uuid,invoice bigint,paid bigint,treatment text,evidence text,invoice_charges jsonb,at timestamptz,request_id uuid);
