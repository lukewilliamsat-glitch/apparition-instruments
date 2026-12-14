-- WATCHTOWER B candidate: additive test-order classification.
-- Apply only via protected release after native fixture acceptance.
begin;
create schema if not exists watchtower_b;
revoke all on schema watchtower_b from public,anon,authenticated,service_role;
create table watchtower_b.test_orders (
 order_id uuid primary key references public.orders(id) on delete cascade,
 actor uuid not null, marked_at timestamptz not null default clock_timestamp()
);
create table watchtower_b.test_order_audit (
 id bigint generated always as identity primary key,
 order_id uuid not null, order_reference text not null,
 actor uuid not null, action text not null check(action in ('mark','unmark')),
 recorded_at timestamptz not null default clock_timestamp()
);
alter table watchtower_b.test_orders enable row level security;
alter table watchtower_b.test_order_audit enable row level security;
revoke all on watchtower_b.test_orders,watchtower_b.test_order_audit from public,anon,authenticated,service_role;
create function public.watchtower_b_test_orders(p_action text,p_order uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' set lock_timeout='2s' as $$
declare actor_id uuid:=auth.uid(); o public.orders%rowtype; changed boolean;
begin
 if actor_id is null or not exists(select 1 from public.admin_members where user_id=actor_id)
 then raise exception 'Admin required' using errcode='42501'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(order_id order by order_id) from watchtower_b.test_orders),'[]'::jsonb);
 end if;
 if p_action is null or p_action not in ('mark','unmark') then
  raise exception 'Unsupported action' using errcode='22023'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found then raise exception 'Order unavailable' using errcode='22023'; end if;
 if p_confirmation is distinct from o.reference then raise exception 'Confirm the exact order reference' using errcode='22023'; end if;
 if p_action='mark' then
  if o.sales_channel::text not in ('DIRECT','WEBSITE') or o.external_reference is not null then
   raise exception 'External commercial orders cannot be classified as tests' using errcode='22023'; end if;
  insert into watchtower_b.test_orders(order_id,actor) values(o.id,actor_id) on conflict do nothing;
  changed:=found;
 else
  delete from watchtower_b.test_orders where order_id=o.id;
  changed:=found;
 end if;
 if changed then
  insert into watchtower_b.test_order_audit(order_id,order_reference,actor,action)
  values(o.id,o.reference,actor_id,p_action);
 end if;
 return jsonb_build_object('test',p_action='mark','changed',changed);
end $$;
revoke all on function public.watchtower_b_test_orders(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.watchtower_b_test_orders(text,uuid,text) to authenticated;
commit;
