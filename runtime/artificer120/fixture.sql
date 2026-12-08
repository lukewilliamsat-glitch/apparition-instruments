create role anon;
create role authenticated;
create schema auth;
create schema ironclad69;
create schema dominion79;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values('22222222-2222-4222-8222-222222222222');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.actor',true),'')::uuid$$;
select set_config('fixture.actor','22222222-2222-4222-8222-222222222222',false);
create table public.components(id text primary key,sku text,name text,category text,manufacturer text,specs jsonb);
create table public.inventory(component_id text primary key,stock_unit text default 'item',quantity bigint);
create table ironclad69.tracking(component_id text primary key);
create table ironclad69.batches(id uuid primary key default gen_random_uuid(),component_id text references ironclad69.tracking,origin text,
 quantity bigint,remaining bigint,cost_minor bigint,lot text, received_at timestamptz default now());
create table ironclad69.movements(component_id text,kind text,previous bigint,delta bigint,resulting bigint,reason text,actor uuid);
create table ironclad69.measurements(id uuid primary key,batch_id uuid references ironclad69.batches,slot int,
 nominal_ohm int not null,resistance_ohm int not null,quality text,taper text,shaft text,notes text,measured_at timestamptz,actor uuid,
 unique(batch_id,slot));
create table ironclad69.sets(id uuid primary key,component_id text,tolerance_bp int,state text,actor uuid,created_at timestamptz default now(),released_at timestamptz);
create table ironclad69.set_members(set_id uuid references ironclad69.sets,unit_id uuid references ironclad69.measurements,active boolean,primary key(set_id,unit_id));
create unique index on ironclad69.set_members(unit_id) where active;
create table dominion79.holds(order_id uuid primary key,state text);
create table dominion79.active_units(unit_id uuid primary key,order_id uuid);
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[]);
create table dominion79.consuming(order_id uuid,transaction_id xid8);
create function ironclad69.reservations(text) returns bigint language sql as $$select 0::bigint$$;
insert into public.components values
 ('cap','CAP-047','0.047 µF Capacitor','capacitors','CDE','{"Value":"0.047µF","Voltage":"200V","Tolerance":"5%","Reference":"225P"}'),
 ('pot','POT-A500','A500K Potentiometer','potentiometers','CTS','{"Resistance":"500kΩ","Taper":"A","Shaft":"Short","Tolerance":"10%"}'),
 ('pot-b','POT-B500','B500K Potentiometer','potentiometers','CTS','{"Resistance":"500kΩ","Taper":"B","Shaft":"Short","Tolerance":"10%"}');
insert into public.inventory(component_id,quantity) values('cap',12),('pot',5),('pot-b',5);
insert into ironclad69.tracking values('cap');
insert into ironclad69.batches(id,component_id,origin,quantity,remaining,cost_minor,lot)
 values('aaaaaaaa-aaaa-4aaa-8aaa-000000000001','cap','receipt',12,12,1200,'Fixture acquisition');
