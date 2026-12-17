-- Read-only projection of existing Financial Core records and QUARTERMASTER.
-- No new calculations of fees, acquisition, refunds or profitability.
create or replace function public.overseer_delivery_cost_intelligence()
returns jsonb language plpgsql stable security definer
set search_path to '' set statement_timeout to '12s'
as $$
begin
 perform overseer_delivery.admin();
 return (
 with eligible as materialized (
  select o.id,o.delivery_pence,eclipse_finance.nexus_b1_row(o) as core
  from public.orders o
  where o.currency='GBP' and o.payment_status in ('paid','partially_refunded','refunded')
   and (o.sales_channel<>'WEBSITE' or (o.paid_at is not null and o.stripe_payment_intent_id is not null))
   and coalesce(o.order_date,o.created_at)>=statement_timestamp()-interval '30 days'
   and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 ), costs as (
  select delivery_pence,
   case when core#>>'{document,costs,shipping,state}'='confirmed'
     and core#>>'{calculation,fulfilmentCosts,shipping}' is not null
     and not exists(select from jsonb_array_elements_text(coalesce(core#>'{calculation,conflicts}','[]')) v where lower(v) like '%shipping%' or lower(v) like '%quartermaster%')
     then (core#>>'{calculation,fulfilmentCosts,shipping}')::bigint end shipping,
   case when core#>>'{document,costs,packaging,state}'='confirmed'
     and core#>>'{calculation,fulfilmentCosts,packaging}' is not null
     and not exists(select from jsonb_array_elements_text(coalesce(core#>'{calculation,conflicts}','[]')) v where lower(v) like '%packaging%' or lower(v) like '%quartermaster%')
     then (core#>>'{calculation,fulfilmentCosts,packaging}')::bigint end packaging
  from eligible
 )
 select jsonb_build_object('periodDays',30,'orders',count(*),
  'postageMinor',case when count(delivery_pence)=count(*) then coalesce(sum(delivery_pence),0) end,
  'shippingMinor',case when count(shipping)>0 then sum(shipping) end,'shippingOrders',count(shipping),
  'packagingMinor',case when count(packaging)>0 then sum(packaging) end,'packagingOrders',count(packaging),
  'contributionMinor',case when count(*)>0 and count(delivery_pence)=count(*) and count(shipping)=count(*) and count(packaging)=count(*)
   then sum(delivery_pence-shipping-packaging) end)
 from costs
 );
end
$$;
revoke all on function public.overseer_delivery_cost_intelligence() from public,anon;
grant execute on function public.overseer_delivery_cost_intelligence() to authenticated;
