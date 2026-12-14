-- Read-only hosted staging target preflight. No credentials or row data exported.
select current_database() database,current_setting('server_version') server_version,
 (select count(*) from supabase_migrations.schema_migrations) migrations,
 (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) migration_hash,
 md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure)) save_hash,
 md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure)) cost_hash,
 to_regprocedure('public.command63_financial_evidence(uuid)') existing_evidence,
 to_regprocedure('eclipse_finance.check_recorded_costs(uuid,jsonb)') existing_guard,
 to_regnamespace('watchtower_b') existing_watchtower,
 (select count(*) from public.orders) orders,(select count(*) from public.order_financial_records) finance;
