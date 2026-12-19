-- Restore the previous worker first, then revert these routines. Preserve order history.
drop function if exists public.marketplace116a_fulfilment_watch(uuid,text,timestamptz,jsonb);
CREATE OR REPLACE FUNCTION marketplace116a.wake_stock_after_import()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.action in ('autonomy-order-import','manual-commercial-order-import') and new.env='production'
  and (new.action='manual-commercial-order-import' or new.data->>'state'='imported') then
  update marketplace116.automation set next_due=least(next_due,clock_timestamp()) where operation='Listing stock' and enabled and failures=0 and next_due>clock_timestamp()
    and not exists(select from marketplace116a.jobs where operation='Listing stock' and status='running');
 end if;
 return new;
end $function$;
revoke all on function marketplace116a.wake_stock_after_import() from public,anon,authenticated,service_role;
