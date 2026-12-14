-- Separate read-only post-check after explicit rollback. Do not impersonate an actor.
select (select count(*) from supabase_migrations.schema_migrations)=65 and
(select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations)='9ce05cce45ad55d9765a5419ca13332c' migration_baseline_restored,
md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure))='e7226e9772be861465e0cd7f9b377f59' save_restored,
md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure))='b2a227f3633e202843d3363b9d3fb3e8' cost_reader_restored,
not exists(select from pg_namespace where nspname in ('marketplace116','marketplace116a','watchtower_b')) new_schemas_absent,
to_regprocedure('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)') is null nexus_absent,
to_regprocedure('public.command63_financial_evidence(uuid)') is null evidence_absent,
to_regprocedure('eclipse_finance.check_recorded_costs(uuid,jsonb)') is null guard_absent,
(select count(*) from public.orders) orders,
(select count(*) from public.order_financial_records) finance;
