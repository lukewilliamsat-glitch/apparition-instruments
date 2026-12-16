do $$begin
 if not exists(select from pg_proc where proname='claim_due' and md5(pg_get_functiondef(oid))='e3644e576f824253f49c099d0d90bb35') then raise exception 'Not restored: claim_due';end if;
 if not exists(select from pg_proc where proname='marketplace116a_job' and md5(pg_get_functiondef(oid))='a80e8d2c5cc621d523d57d862bd88ab3') then raise exception 'Not restored: marketplace116a_job';end if;
 if not exists(select from pg_proc where proname='marketplace116a_autonomy_import' and md5(pg_get_functiondef(oid))='5afa32c6852e72169b629855be5134b8') then raise exception 'Not restored: marketplace116a_autonomy_import';end if;
 if not exists(select from pg_proc where proname='autonomy_fee_plan' and md5(pg_get_functiondef(oid))='38a4a7aaf3e5f8c12b696dc903b242da') then raise exception 'Not restored: autonomy_fee_plan';end if;
 if not exists(select from pg_proc where proname='autonomy_finance_document_plan' and md5(pg_get_functiondef(oid))='97ea37c039ac9ce970ed0b06a85beeba') then raise exception 'Not restored: autonomy_finance_document_plan';end if;
 if not exists(select from pg_proc where proname='marketplace116a_autonomy_finance' and md5(pg_get_functiondef(oid))='b9225da23d79292e08e08863f0b96861') then raise exception 'Not restored: marketplace116a_autonomy_finance';end if;
end$$;
rollback;
