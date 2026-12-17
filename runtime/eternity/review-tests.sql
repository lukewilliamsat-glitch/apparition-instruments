do $$declare j jsonb;
begin
 assert (select count(*) from marketplace116a.issues where closed_at is not null)=2;
 assert (select count(*) from marketplace116a.issues where closed_at is null)=3;
 assert not exists(select from marketplace116a.issues where closed_at is not null and subject<>'fixture');
 assert (select orders from eternity_snapshot)=(select md5(string_agg(to_jsonb(o)::text,'' order by o.id)) from public.orders o);
 assert (select finance from eternity_snapshot)=(select md5(string_agg(to_jsonb(f)::text,'' order by f.order_id)) from public.order_financial_records f);
end $$;
