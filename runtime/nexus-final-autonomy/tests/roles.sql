do $$
declare r record;
begin
 for r in select p.oid::regprocedure sig,n.nspname from pg_proc p join pg_namespace n on p.pronamespace=n.oid
  where p.proname in ('claim_due','marketplace116a_job','marketplace116a_autonomy_import','autonomy_fee_plan','autonomy_finance_document_plan','marketplace116a_autonomy_finance')
 loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',r.sig);
  if r.nspname='public' then execute format('grant execute on function %s to service_role',r.sig);end if;
 end loop;
end$$;
