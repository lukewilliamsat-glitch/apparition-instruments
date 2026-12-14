revoke execute on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb),public.command63_financial_read(uuid),public.command63_financial_evidence(uuid) from public,anon,service_role;
grant execute on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb),public.command63_financial_read(uuid),public.command63_financial_evidence(uuid) to authenticated;
alter table public.order_financial_records force row level security;
