-- Disposable CI only. Extend the previous catalogue fixture after its own regression checks.
alter table public.components add column created_at timestamptz default now(), add column updated_at timestamptz default now();
alter table public.inventory add column updated_at timestamptz default now();
alter table specimen115b.association add column revision int default 1, add column updated_at timestamptz default now();
alter table ironclad69.tracking add primary key (component_id), add foreign key(component_id) references public.inventory(component_id);
alter table ironclad69.movements add column source uuid, add column delta bigint, add foreign key(component_id) references ironclad69.tracking(component_id);
alter table ironclad69.batches add primary key(id), add column origin text, add column remaining bigint,
 add column receipt_id uuid, add column line_id uuid, add column cost_minor bigint, add column cost_evidence_date date,
 add column evidence text default '',add foreign key(component_id) references ironclad69.tracking(component_id);
alter table ironclad69.cost_snapshots add column batch_id uuid;
alter table ironclad69.constituent_snapshots add column batch_id uuid;
create schema artificer120;
create table artificer120.sessions(batch uuid references ironclad69.batches);
create table ironclad69.opening_evidence(batch_id uuid references ironclad69.batches);
create table ironclad69.measurements(batch_id uuid references ironclad69.batches);
create table ironclad69.foundry_runs(batch_id uuid references ironclad69.batches);
create table ironclad69.stock_context(component_id text);
create table ironclad69.requests(id uuid,action text);
create table specimen115b.audit(request_id uuid, component_id text);
create function public.specimen115b_write(p_action text,p_data jsonb,p_request uuid) returns jsonb language plpgsql as $$
declare x jsonb:=p_data->'items'->0;
begin
 assert p_action='associate' and x->'specimen_id'='null'::jsonb and p_request is not null;
 delete from specimen115b.association where component_id=x->>'component_id' and revision=(x->>'revision')::int;
 if not found then raise exception 'Conflict' using errcode='40001';end if;
 insert into specimen115b.audit values(p_request,x->>'component_id');
 return '[]';
end$$;
