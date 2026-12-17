CREATE OR REPLACE FUNCTION public.nexus_outbound(p_job uuid, p_subject text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
 SET lock_timeout TO '2s'
AS $function$
declare op text; actor uuid; variant_key text:='128238107353:AI-CAP-CDE-225P-223J-200V-S01';
 rejected uuid; via_variation boolean:=false; x jsonb; rec marketplace116a.provider_intent%rowtype; k text:=p_data->>'key';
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
 -- Bind the alternate variation transport to the single definitive rejection.
 -- No fallback for a timeout, unknown outcome, dispatch or a different seller.
 if op='Listing stock' and (p_action='read' or k=variant_key) then
  select i.id into rejected from marketplace116a.provider_intent i
   join marketplace116.activity a on a.env='production' and a.action='nexus-stock-recheck' and a.data->>'intent'=i.id::text
   join marketplace116.activity b on b.env=a.env and b.action='nexus-outbound' and b.data->>'job'=a.data->>'job'
   where i.operation=op and i.subject=p_subject and i.item=variant_key and b.data->>'operation'=op
    and b.data->>'held'='1' and b.data#>>'{reasons,ack-21916735}'='1'
    and exists(select from jsonb_array_elements(case when jsonb_typeof(b.data->'readings')='array' then b.data->'readings' else '[]'::jsonb end) r
      where r->>'key'=i.item and r->>'expected'=i.quantity::text and r->>'available'<>r->>'expected')
   order by i.attempted_at desc limit 1;
  via_variation:=rejected is not null and k=variant_key;
 end if;
 if p_action='read' then
  return (select coalesce(jsonb_agg(v||jsonb_build_object('pending',t.id,'attemptQuantity',t.quantity,'priorRevision',t.revision,
   'variantRoute',rejected is not null and v->>'key'=variant_key,
   'canRecover',coalesce(op='Listing stock' and t.attempted_at<=now()-interval '5 minutes'
    and t.revision=v->>'revision' and t.quantity::text=v->>'quantity'
    and case when rejected is not null and v->>'key'=variant_key then
      t.id=rejected and not exists(select from marketplace116.activity a where a.env='production' and a.action='nexus-stock-variation' and a.data->>'intent'=t.id::text)
     else not exists(select from marketplace116.activity a where a.env='production' and a.action='nexus-stock-recheck' and a.data->>'intent'=t.id::text)
    end,false))),'[]')
   from marketplace116a.outbound_rows(op,p_subject) v left join marketplace116a.provider_intent t on t.operation=op and t.subject=p_subject and t.item=v->>'key' and t.confirmed_at is null);
 end if;
 if p_action='report' then
  insert into marketplace116.activity(actor,env,action,data) values(actor,'production','nexus-outbound',jsonb_build_object('operation',op,'job',p_job,'readings',case when op='Listing stock' and octet_length((p_data->'readings')::text)<14000 then p_data->'readings' end,
  'observed',case when op='Listing stock' and octet_length((p_data->'observed')::text)<2200 then p_data->'observed' end,'examined',(p_data->>'examined')::int,'confirmed',(p_data->>'confirmed')::int,'held',(p_data->>'held')::int,'aligned',coalesce((p_data->>'aligned')::int,0),'reasons',coalesce((select jsonb_object_agg(key,value) from jsonb_each(coalesce(p_data->'reasons','{}')) where (key ~ '^ack-[0-9]{1,9}$' or key in ('xml','ack','item','listing','seller','marketplace','inactive','variation','sku','quantity','transport','pending','zero','unimported','changed','claim','readback','batch')) and jsonb_typeof(value)='number'),'{}'::jsonb)));
  return 'true';
 end if;
 if p_action='attempt' or (p_action='recover' and op='Listing stock') then
  if op='Listing stock' then
   perform 1 from public.inventory where component_id=p_data->>'target' or component_id in (select b.component_id from public.assembly_bom b where b.assembly_id=p_data->>'target') order by component_id for share;
  else
   perform 1 from public.orders where id=k::uuid for share;
   perform 1 from quartermaster79.packing where order_id=k::uuid for share;
  end if;
  select v into x from marketplace116a.outbound_rows(op,p_subject) v where v->>'key'=k;
  if x is null or x->>'revision' is distinct from p_data->>'revision' or (op='Listing stock' and (x->>'target' is distinct from p_data->>'target' or x->>'quantity' is distinct from p_data->>'quantity' or (x->>'quantity')::int<1)) then return null;end if;
  if op='Listing stock' and (coalesce(p_data->'variantRoute','false'::jsonb) is distinct from to_jsonb(via_variation)
     or (via_variation and (x->>'variation' is distinct from 'Single Capacitor' or x->>'units'<>'1'
       or x->>'target'<>'cde-022' or p_data->>'variantRead' is distinct from 'verified'))) then return null;end if;
  if p_action='recover' then
   select * into rec from marketplace116a.provider_intent t
    where t.id=(p_data->>'pending')::uuid and t.operation=op and t.subject=p_subject and t.item=k
    and t.confirmed_at is null and t.attempted_at<=now()-interval '5 minutes'
    and t.revision=x->>'revision' and t.quantity=(x->>'quantity')::int and t.quantity between 1 and 999999
    and t.quantity::text<>p_data->>'observedAvailable' and p_data->>'observedAvailable'~'^[0-9]{1,9}$' for update;
   if not found then return null;end if;
   if via_variation and rec.id<>rejected then return null;end if;
   if exists(select from marketplace116.activity a where a.env='production' and a.action=case when via_variation then 'nexus-stock-variation' else 'nexus-stock-recheck' end
     and a.data->>'intent'=rec.id::text) then return null;end if;
   -- Two independent prior jobs must agree with both fresh seller reads.
   if (select count(distinct a.data->>'job')>=2 and bool_and(coalesce(
         z->>'available'=p_data->>'observedAvailable' and z->>'expected'=x->>'quantity',false))
      from marketplace116.activity a cross join lateral jsonb_array_elements(
        case when jsonb_typeof(a.data->'readings')='array' then a.data->'readings' else '[]'::jsonb end) z
      where a.at>=rec.attempted_at and a.env='production' and a.action='nexus-outbound'
        and a.data->>'operation'=op and a.data->>'job'<>p_job::text and z->>'key'=k) is not true then return null;end if;
   insert into marketplace116.activity(actor,env,action,data) values(actor,'production',case when via_variation then 'nexus-stock-variation' else 'nexus-stock-recheck' end,
    jsonb_build_object('intent',rec.id,'job',p_job,'quantity',rec.quantity));
   return to_jsonb(rec.id);
  end if;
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
end $function$;
