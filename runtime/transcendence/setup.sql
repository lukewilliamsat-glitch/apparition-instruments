-- Disposable, bounded fixture for the real receipt writer, not a production schema change.
create schema artificer120;
create table ironclad69.tracking(component_id text primary key,revision bigint not null default 1);
create table ironclad69.requests(id uuid primary key,actor uuid,action text,body_hash bytea,result jsonb);
create table ironclad69.purchase_orders(id uuid primary key,state text,revision bigint,reference text,evidence text);
create table ironclad69.purchase_lines(id uuid primary key,po_id uuid,component_id text,quantity bigint,received bigint,merchandise_minor bigint,allocation_minor bigint);
create table ironclad69.receipts(id uuid primary key default gen_random_uuid(),po_id uuid,actor uuid,reference text,notes text,effective_date date,unique(po_id,reference));
create table ironclad69.batches(id uuid primary key default gen_random_uuid(),component_id text,origin text,receipt_id uuid,line_id uuid,lot text default '',notes text default '',quantity bigint check(quantity>0),remaining bigint check(remaining>=0 and remaining<=quantity),cost_minor bigint,evidence text default '',cost_evidence_date date);
create table ironclad69.movements(component_id text,kind text,previous bigint,delta bigint,resulting bigint,reason text,actor uuid,source uuid,check(previous+delta=resulting));
create table ironclad69.measurements(batch_id uuid references ironclad69.batches);
create table ironclad69.cost_snapshots(batch_id uuid references ironclad69.batches);
create table ironclad69.constituent_snapshots(batch_id uuid references ironclad69.batches);
create table ironclad69.opening_evidence(batch_id uuid references ironclad69.batches);
create table artificer120.sessions(batch uuid references ironclad69.batches);
create table ironclad69.sets(id uuid);
create function ironclad69.actor() returns uuid language sql as $$select public.command63_finance_actor()$$;
create function ironclad69.clean(text,int,int) returns text language plpgsql as $$begin if length(coalesce($1,'')) not between $2 and $3 then raise exception 'Invalid evidence';end if;return coalesce($1,'');end$$;
create function ironclad69.integer(jsonb,bigint,bigint) returns bigint language plpgsql as $$begin if ($1#>>'{}') !~ '^\d+$' or ($1#>>'{}')::bigint not between $2 and $3 then raise exception 'Invalid quantity';end if;return ($1#>>'{}')::bigint;end$$;
create function ironclad69.business_date(text) returns date language sql as $$select coalesce($1::date,current_date)$$;
