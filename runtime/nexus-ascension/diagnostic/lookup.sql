begin;
-- Candidate only. Service-only lookup after authenticated, explicitly configured owner gate in host.
create function public.nexus_ascension_billing_order(p_actor uuid,p_order uuid,p_subject text)
returns jsonb language sql stable security definer set search_path='' as $body$
 select case when count(*)=1 then jsonb_build_object('ref',min(l.ref),'reference',min(o.reference)) end
 from public.orders o
 join marketplace116.link l on l.order_id=o.id and l.ref=o.external_reference
 join marketplace116.connection c on c.env=l.env and c.subject=l.subject
 where o.id=p_order and o.sales_channel='EBAY' and o.reference in ('AI-010055','AI-010106')
 and l.env='production' and l.subject=p_subject and c.expires_at>now()
 and l.ref ~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$'
 and exists(select 1 from public.admin_members a where a.user_id=p_actor)
$body$;
revoke all on function public.nexus_ascension_billing_order(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.nexus_ascension_billing_order(uuid,uuid,text) to service_role;
commit;
