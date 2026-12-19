-- SENTINEL II. Install before the scheduled worker overlay. No data backfill.
-- Service calls require the existing verified production importer and live job.
create or replace function public.marketplace116a_fulfilment_watch(
 p_job uuid,p_subject text,p_observed_at timestamptz,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='1s' set statement_timeout='6s'
as $watch$
declare
 j marketplace116a.jobs%rowtype; actor_id uuid; entry jsonb; proof jsonb; sale_ref text; o public.orders%rowtype;
 source_lines jsonb; msg text; changed integer:=0; held integer:=0; n integer; ok boolean;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation is distinct from 'Order import' or j.status is distinct from 'running'
  or j.started_at is null or j.lease_until is null or j.lease_until<=clock_timestamp()+interval '10 seconds'
  or p_observed_at is null or p_observed_at<greatest(j.started_at-interval '5 seconds',clock_timestamp()-interval '2 minutes')
  or p_observed_at>clock_timestamp()+interval '5 seconds' then
   raise exception 'Fresh running import lease required' using errcode='42501';
 end if;
 select c.authorizer into actor_id from marketplace116a.capabilities c
 join public.admin_members m on m.user_id=c.authorizer
 join marketplace116.automation a using(operation)
 join marketplace116.connection s on s.env='production' and s.subject=p_subject and s.expires_at>clock_timestamp()
 where c.operation=j.operation and c.provider_verified_at is not null and a.enabled and a.failures=0
 for share of a,c,m,s;
 if actor_id is null or marketplace116a.privacy_scope_ready() is not true then
   raise exception 'Verified import authority required' using errcode='42501';
 end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>96000 then raise exception 'Invalid observations';end if;
 n:=jsonb_array_length(p_rows);
 if n>50 or (select count(distinct x->>'ref') from jsonb_array_elements(p_rows)x)<>n or
    (select count(*) from jsonb_array_elements(p_rows)x where x->>'reason'='verified')>10 then
   raise exception 'Duplicate or excessive observations';end if;
 if exists(select from marketplace116.activity a where a.env='production' and a.action='fulfilment-check' and a.data->>'job'=p_job::text) then
   raise exception 'Observation already consumed';
 end if;
 for entry in select value from jsonb_array_elements(p_rows) order by value->>'ref' loop
  sale_ref:=entry->>'ref';proof:=entry->'proof';
  if sale_ref!~'^[0-9]{2}-[0-9]{5}-[0-9]{5}$' or
     coalesce(entry->>'reason','') not in ('missing','identity','payment','conflict','verified') then
   raise exception 'Unsupported observation';end if;
  msg:=case entry->>'reason'
   when 'missing' then 'Paid eBay sale missing locally. Review import history and stock before any deduction.'
   when 'identity' then 'Conflicting order references. Check the seller and both records before packing.'
   when 'payment' then 'Check payment, cancellation and refunds on eBay before packing.'
   else 'Fulfilment needs review. Check eBay, line quantities and packing before sending anything.' end;
  if entry->>'reason'='verified' then
   perform pg_advisory_xact_lock(hashtextextended('marketplace116-dispatch:'||sale_ref,0));
   select * into o from public.orders t where t.id=(entry->>'id')::uuid and t.sales_channel='EBAY'
     and t.external_reference=sale_ref for update;
   ok:=found and o.status='pending' and o.payment_status='paid' and o.fulfillment_applied_at is not null
    and o.paid_at is not null and o.currency='GBP' and o.refunded_pence=0 and o.latest_refund_at is null
    and o.dispatch_details='{}'::jsonb and o.confirmation_email_status='legacy' and jsonb_typeof(o.status_history)='array'
    and proof @> '{"payment":"PAID","fulfilment":"FULFILLED","cancel":"NONE_REQUESTED","refunds":0}'::jsonb
    and proof->>'ref'=sale_ref and proof->'total'=to_jsonb(o.total_pence) and o.total_pence>0
    and proof->'postage'=to_jsonb(o.delivery_pence) and o.delivery_pence>=0
    and (proof->>'created')::timestamptz between p_observed_at-interval '7 days' and p_observed_at
    and o.order_date=((proof->>'created')::timestamptz at time zone 'Europe/London')::date
    and jsonb_typeof(proof->'lines')='array' and jsonb_array_length(proof->'lines') between 1 and 10
    and not exists(select from public.orders t where t.id<>o.id and t.sales_channel='EBAY'
      and t.external_reference_key in (lower(sale_ref),lower(proof->>'legacy')))
    and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
    and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
    and not exists(select from quartermaster79.packing k where k.order_id=o.id)
    and not exists(select from marketplace116a.manual_sync_orders v where v.order_id=o.id and v.finished_at is null)
    and not exists(select from marketplace116.notification t where t.order_id=o.id)
    and exists(select from marketplace116a.buyer_links b where b.order_id=o.id)
    and exists(select from ironclad69.order_average_cost a where a.order_id=o.id)
    and exists(select from public.order_financial_records f where f.order_id=o.id and f.order_basis_hash=public.command63_finance_basis(o))
    and (select count(*)=1 from marketplace116a.import_attempts i where i.subject=p_subject and i.provider_ref=sale_ref
      and i.state='imported' and i.stock='deduct' and i.order_id=o.id);
   if ok is true then
    select l.evidence into source_lines from marketplace116.link l where l.env='production'
     and l.subject=p_subject and l.ref=sale_ref and l.order_id=o.id for share;
    ok:=found and jsonb_array_length(source_lines)=jsonb_array_length(proof->'lines')
     and jsonb_array_length(source_lines)=jsonb_array_length(o.items)
     and (select count(distinct x->>'id') from jsonb_array_elements(source_lines)x)=jsonb_array_length(source_lines)
     and (select sum((x->>'total')::bigint) from jsonb_array_elements(source_lines)x)+o.delivery_pence=o.total_pence
     and not exists(
      select from jsonb_array_elements(source_lines) with ordinality s(e,k)
      cross join lateral (select o.items->(s.k::int-1) item) v
      where (e->>'id'~'^[A-Za-z0-9!_-]{1,80}$' and e->>'qty'~'^[1-9][0-9]?$'
       and e#>>'{mapping,units}'~'^[1-9][0-9]?$' and nullif(e->>'sku','') is not null
       and item->>'productId'=e#>>'{mapping,id}' and item->>'sku'=e#>>'{mapping,sku}'
       and item->'lineTotal'=e->'total' and (item->>'quantity')::int=(e->>'qty')::int*(e#>>'{mapping,units}')::int
       and exists(select from jsonb_array_elements(proof->'lines') p where
         p=jsonb_build_object('id',e->'id','listing',e->'listing','sku',e->'sku','variationId',e->'variationId',
          'qty',e->'qty','base',e->'base','total',e->'total'))) is not true);
   end if;
   if ok is true then
    insert into marketplace116.observed_dispatch(env,subject,ref,fulfilled) values('production',p_subject,sale_ref,true)
     on conflict(env,subject,ref) do update set fulfilled=true;
    update public.orders set status='dispatched',updated_at=now(),
     status_history=status_history||jsonb_build_array(jsonb_build_object('type','marketplace_fulfilment',
       'status','dispatched','previousStatus','pending','actor',actor_id,'source','verified eBay',
       'at',now(),'job',p_job,'trackingRecorded',false))
     where id=o.id and status='pending';
    if not found then raise exception 'Order changed during verification';end if;
    changed:=changed+1;
    continue;
   end if;
  end if;
  insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
   values('production',p_subject,'fulfilment:'||sale_ref,sale_ref,'fulfilment',msg)
   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    closed_at=null,closed_by=null,resolution=null;
  held:=held+1;
 end loop;
 -- A blank provider page never closes an order exception. Require a real,
 -- seller-linked terminal local record or the exact missing-sale import.
 update marketplace116a.issues i set closed_at=now(),closed_by=actor_id,resolution='Resolved by provider recheck'
 where i.env='production' and i.subject=p_subject and i.kind='fulfilment' and i.closed_at is null
 and (i.issue_key='fulfilment:coverage' or (i.issue_key='fulfilment:'||i.ref and exists(
  select from marketplace116.link l join public.orders t on t.id=l.order_id and t.sales_channel='EBAY'
   and t.external_reference=l.ref where l.env=i.env and l.subject=i.subject and l.ref=i.ref
   and not exists(select from marketplace116a.order_archive a where a.order_id=t.id)
   and not exists(select from watchtower_b.test_orders a where a.order_id=t.id)
   and (t.status in ('completed','dispatched','cancelled') or
        (i.detail like 'Paid eBay sale missing locally.%' and t.fulfillment_applied_at is not null)))
   and not exists(select from jsonb_array_elements(p_rows)x where x->>'ref'=i.ref and x->>'reason'<>'verified')
   and i.seen_at<now()));
 if j.lease_until<=clock_timestamp() or marketplace116a.privacy_scope_ready() is not true then
   raise exception 'Eligibility changed';end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor_id,'production','fulfilment-check',
  jsonb_build_object('job',p_job,'checked',n,'updated',changed,'held',held));
 return jsonb_build_object('checked',n,'updated',changed,'held',held);
end $watch$;
revoke all on function public.marketplace116a_fulfilment_watch(uuid,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.marketplace116a_fulfilment_watch(uuid,text,timestamptz,jsonb) to service_role;

-- Recheck through the scheduler after a confirmed import if the latest
-- complete stock report was held solely by unimported orders. No counter reset.
CREATE OR REPLACE FUNCTION marketplace116a.wake_stock_after_import()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.action in ('autonomy-order-import','manual-commercial-order-import') and new.env='production'
  and (new.action='manual-commercial-order-import' or new.data->>'state'='imported') then
  update marketplace116.automation set next_due=least(next_due,clock_timestamp()) where operation='Listing stock' and enabled and next_due>clock_timestamp()
    and (failures=0 or (
     last_error='Provider or local prerequisite failed'
     and not exists(select from marketplace116a.provider_intent i where i.operation='Listing stock'
       and (i.confirmed_at is null or i.receipt is null or i.confirmed_at<i.attempted_at))
     and exists(
      select from (select * from marketplace116a.jobs where operation='Listing stock' order by due_at desc limit 1) j
      join marketplace116.activity h on h.env='production' and h.action='nexus-outbound'
       and h.data->>'operation'='Listing stock' and h.data->>'job'=j.id::text
       and h.at between j.started_at and j.finished_at
      where j.status='retry' and j.code='Provider or local prerequisite failed'
       and j.finished_at>clock_timestamp()-interval '65 minutes' and j.finished_at<=clock_timestamp()
       and h.data->'reasons'=jsonb_build_object('unimported',h.data->'held')
       and h.data->'confirmed'='0'::jsonb
       and case when h.data->>'held'~'^[1-9][0-9]{0,4}$' and h.data->>'aligned'~'^[0-9]{1,5}$'
            and h.data->>'examined'~'^[1-9][0-9]{0,4}$'
        then (h.data->>'aligned')::integer+(h.data->>'held')::integer=(h.data->>'examined')::integer else false end
     )))
    and not exists(select from marketplace116a.jobs where operation='Listing stock' and status in ('queued','running'));
 end if;
 return new;
end $function$;
revoke all on function marketplace116a.wake_stock_after_import() from public,anon,authenticated,service_role;
