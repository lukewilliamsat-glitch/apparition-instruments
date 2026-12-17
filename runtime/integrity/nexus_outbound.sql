CREATE OR REPLACE FUNCTION public.nexus_outbound(p_job uuid, p_subject text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
 SET lock_timeout TO '2s'
AS $function$
declare op text; actor uuid; x jsonb; rec marketplace116a.provider_intent%rowtype; k text:=p_data->>'key';
begin
 select j.operation,c.authorizer into op,actor from marketplace116a.jobs j
 join marketplace116.automation a using(operation) join marketplace116a.capabilities c using(operation)
 join public.admin_members m on m.user_id=c.authorizer
 join marketplace116.connection s on s.env='production' and s.subject=p_subject and s.expires_at>clock_timestamp()
 where j.id=p_job and j.operation in ('Listing stock','Dispatch') and j.status='running' and j.lease_until>clock_timestamp()+interval '10 seconds' and a.enabled
 and c.evidence='NEXUS verified seller scope '||md5(p_subject) for update of j for share of a,c,m,s;
 if op is null or not marketplace116a.privacy_scope_ready() or
 not exists(select from marketplace116.automation where operation='Order import' and enabled and failures=0 and last_success>now()-interval '20 minutes')
 then raise exception 'Active verified job required' using errcode='42501';end if;
 if p_action='read' then
  return (select coalesce(jsonb_agg(v||jsonb_build_object('pending',t.id,'attemptQuantity',t.quantity,'priorRevision',t.revision)),'[]')
   from marketplace116a.outbound_rows(op,p_subject) v left join marketplace116a.provider_intent t on t.operation=op and t.subject=p_subject and t.item=v->>'key' and t.confirmed_at is null);
 end if;
 if p_action='report' then
  insert into marketplace116.activity(actor,env,action,data) values(actor,'production','nexus-outbound',jsonb_build_object('operation',op,'job',p_job,'examined',(p_data->>'examined')::int,'confirmed',(p_data->>'confirmed')::int,'held',(p_data->>'held')::int,'aligned',coalesce((p_data->>'aligned')::int,0),'reasons',coalesce((select jsonb_object_agg(key,value) from jsonb_each(coalesce(p_data->'reasons','{}')) where (key ~ '^ack-[0-9]{1,9}$' or key in ('xml','ack','item','listing','seller','marketplace','inactive','variation','sku','quantity','transport','pending','zero','unimported','changed','claim','readback','batch')) and jsonb_typeof(value)='number'),'{}'::jsonb)));
  return 'true';
 end if;
 if p_action='attempt' then
  if op='Listing stock' then
   perform 1 from public.inventory where component_id=p_data->>'target' for share;
  else
   perform 1 from public.orders where id=k::uuid for share;
   perform 1 from quartermaster79.packing where order_id=k::uuid for share;
  end if;
  select v into x from marketplace116a.outbound_rows(op,p_subject) v where v->>'key'=k;
  if x is null or x->>'revision' is distinct from p_data->>'revision' or (op='Listing stock' and (x->>'target' is distinct from p_data->>'target' or x->>'quantity' is distinct from p_data->>'quantity' or (x->>'quantity')::int<1)) then return null;end if;
  insert into marketplace116a.provider_intent(job,operation,subject,item,revision,quantity)
   values(p_job,op,p_subject,k,x->>'revision',(x->>'quantity')::int) on conflict do nothing returning * into rec;
  return to_jsonb(rec.id);
 elsif p_action='confirm' then
  update marketplace116a.provider_intent set confirmed_at=clock_timestamp(),receipt=p_data->>'receipt'
  where id=(p_data->>'id')::uuid and subject=p_subject and operation=op and item=k and confirmed_at is null
   and ((op='Listing stock' and quantity::text=p_data->>'receipt') or
   (op='Dispatch' and revision=p_data->>'revision' and p_data->>'receipt' ~ '^[a-zA-Z0-9_.!:-]{1,120}$'))
  returning * into rec;
  return to_jsonb(rec.id is not null);
 end if;
 raise exception 'Unsupported action';
end $function$

;
