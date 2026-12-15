-- Extend accepted measured settlement fixture; unrelated purchase branches are not exercised.
create table ironclad69.requests(id uuid primary key,actor uuid,action text,body_hash bytea,result jsonb);
create table ironclad69.purchase_orders(id uuid primary key);
create table ironclad69.purchase_lines(id uuid primary key);
create table ironclad69.stocktakes(id uuid primary key default gen_random_uuid(),actor uuid,reason text,state text default 'open',applied_at timestamptz);
create table ironclad69.stocktake_lines(stocktake_id uuid,component_id text,expected bigint,revision bigint,counted bigint,primary key(stocktake_id,component_id));
