-- Owner-reviewed activation after Pages. No inventory backfill or recipe seeds.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
create schema ironclad_v;
revoke all on schema ironclad_v from public,anon,authenticated;
grant usage on schema ironclad_v to authenticated;

-- Reconcile a complete original adjustment against actual loose counts.
-- Use the same preview, recipe lock and part pricing as a normal build.
-- Do not reissue the output, rewrite orders, or value undocumented openings.
create function ironclad_v.history(body jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $v$
declare
 who uuid:=ironclad69.actor();
 original ironclad69.batches%rowtype;
 prior ironclad69.foundry_runs%rowtype;
 plan jsonb; result jsonb; part jsonb; saved jsonb; item text;
 proof text:=btrim(body->>'evidence'); stamp text;
 output text:=body->>'output'; qty integer;
begin
 if who is null or auth.uid() is distinct from who then raise exception 'Admin access required' using errcode='42501';end if;
 if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>4096 or
    coalesce(length(proof),0) not between 8 and 200 or jsonb_typeof(body->'evidence') is distinct from 'string'
    or jsonb_typeof(body->'counts') is distinct from 'object' or output is null
    or coalesce(body->>'quantity','') !~ '^[1-9][0-9]{0,4}$'
 then raise exception 'Enter the original quantity, counted loose stock and build evidence.';end if;
 if request_id is not null then
   perform pg_advisory_xact_lock(hashtextextended(request_id::text,117));
   select f.* into prior from ironclad69.foundry_runs f where f.request_id=history.request_id;
   if found then
    if prior.actor<>who or prior.body<>body or prior.receipt->>'historical' is distinct from 'true'
    then raise exception 'Build reference already used';end if;
    return prior.receipt||'{"replayed":true}'::jsonb;
   end if;
 end if;
 qty:=(body->>'quantity')::integer;
 plan:=public.ironclad_foundry('preview',jsonb_build_object('output',output,'version',body->'version',
   'quantity',qty,'capWaste',0,'resWaste',0,'note',proof),null);
 select * into original from ironclad69.batches b where b.id=(body->>'batch')::uuid and b.component_id=output for update;
 if not found or original.origin<>'adjustment' or original.quantity<>qty or original.remaining<=0
    or original.cost_minor is not null or original.receipt_id is not null or original.line_id is not null
    or coalesce(original.evidence,'') like 'Foundry %'
    or exists(select from ironclad69.foundry_runs f where f.batch_id=original.id)
    or exists(select from ironclad69.measurements m where m.batch_id=original.id)
    or exists(select from ironclad69.opening_evidence e where e.batch_id=original.id)
 then raise exception 'Select an unpriced, unmeasured adjustment with remaining units. Check its original quantity.';end if;
 if (plan->>'max')::bigint<qty or plan->>'unitMicro' is null or plan#>>'{output,revision}' is null
    or plan#>>'{output,before}' is distinct from plan#>>'{output,available}'
    or (body->'finished') is distinct from plan#>'{output,before}'
    or (body->'remaining') is distinct from to_jsonb(original.remaining)
 then raise exception 'Confirm finished stock and sufficient fully costed parts with no holds.';end if;
 for part in select value from jsonb_array_elements(plan->'parts') loop
   item:=part->>'id';
   if part->>'revision' is null or part->>'before' is distinct from part->>'available'
     or body->'counts'->item is distinct from part->'after'
     or exists(select from ironclad69.measurements m join ironclad69.batches b on b.id=m.batch_id where b.component_id=item and b.remaining>0)
   then raise exception 'Loose counts must match stock less this entire build. Resolve holds and measured parts separately.';end if;
 end loop;
 saved:=to_jsonb(original);
 plan:=(plan-'stamp')||jsonb_build_object('historical',true,'batch',original.id,'remaining',original.remaining,
  'used',qty-original.remaining,'output',(plan->'output')||jsonb_build_object('after',plan#>'{output,before}'));
 stamp:=encode(sha256(convert_to(jsonb_build_array(plan,saved,who)::text,'UTF8')),'hex');
 if request_id is null then return plan||jsonb_build_object('stamp',stamp);end if;
 if body->>'stamp' is distinct from stamp or body->'confirm' is distinct from 'true'::jsonb
 then raise exception 'Preview the latest counts again' using errcode='40001';end if;
 for part in select value from jsonb_array_elements(plan->'parts') loop
  perform ironclad69.change_qty(part->>'id',(part->>'before')::bigint,(part->>'after')::bigint,
   'manufacture_input','Historical parts for '||output||' · '||proof,who,request_id);
 end loop;
 update ironclad69.batches set evidence='Foundry '||request_id::text,
    cost_minor=round((plan->>'valueMicro')::numeric/10000)::bigint where id=original.id;
 update ironclad69.tracking set revision=revision+1 where component_id=output;
 insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
 values(output,'historical_build',(body->>'finished')::bigint,0,(body->>'finished')::bigint,
    'Existing build cost linked · '||proof,who,request_id);
 result:=plan||jsonb_build_object('reference',request_id,'builtAt',now(),'previousEvidence',original.evidence);
 insert into ironclad69.foundry_runs(request_id,actor,body,output_id,version,units,unit_micro,batch_id,receipt)
 values(request_id,who,body,output,(plan->>'version')::int,qty,(plan->>'unitMicro')::numeric,original.id,result);
 return result;
end $v$;

-- Only return exception references and aggregates to inventory admins.
create function ironclad_v.checks() returns jsonb
language plpgsql stable security definer set search_path='' as $checks$
declare who uuid:=ironclad69.actor(); summary jsonb;
begin
 if who is null or auth.uid() is distinct from who then raise exception 'Admin access required' using errcode='42501';end if;
 with moves as (
  select m.*,lag(resulting) over(partition by component_id order by id) prev,
    row_number() over(partition by component_id order by id desc) pos
  from ironclad69.movements m
 ), problems as (
  select distinct m.component_id from moves m left join public.inventory i using(component_id)
  where previous+delta<>resulting or resulting<0 or prev<>previous or (pos=1 and resulting is distinct from i.quantity)
  union select t.component_id from ironclad69.tracking t where not exists(select from moves m where m.component_id=t.component_id)
 ), receipts as (
  select b.line_id,b.component_id,r.po_id,sum(b.quantity) qty,sum(b.cost_minor) amount,bool_or(b.cost_minor is null) unpriced
  from ironclad69.batches b left join ironclad69.receipts r on r.id=b.receipt_id
  where b.origin='receipt' group by 1,2,3
 ), discrepancies as (
  select coalesce(l.po_id,r.po_id) id from ironclad69.purchase_lines l full join receipts r
   on l.id=r.line_id and l.po_id=r.po_id and l.component_id=r.component_id
  where l.id is null or coalesce(r.qty,0)<>l.received or l.received>l.quantity or r.unpriced or
    coalesce(r.amount,0)<>trunc((l.merchandise_minor+l.allocation_minor)::numeric*l.received/nullif(l.quantity,0))
  union select o.id from ironclad69.purchase_orders o join ironclad69.purchase_lines l on l.po_id=o.id
   where o.state in ('ordered','partial','received')
   group by o.id having (o.state='received') is distinct from bool_and(l.received=l.quantity)
   or sum(l.allocation_minor)<>(select sum(coalesce((o.charges->>k)::bigint,0)*case when k='credit' then -1 else 1 end)
   from unnest(array['freight','nonRecoverableTax','extra','duty','credit']) k)
 ), orders as (
  select o.id,o.reference,o.created_at,
   case when exists(select from jsonb_array_elements(f.document->'lines') l where l->>'costSource' ~* 'internal test|fixture')
     then 'Test cost on an unmarked order'
    when exists(select from jsonb_array_elements(o.items) i where i->>'sku' ~* '^test($|[ -])') then 'Check possible test order'
    when f.order_id is null then 'Missing financial record'
    when exists(select from jsonb_array_elements(f.document->'lines') l where l->>'costState'='unknown' or l->>'unitCostMicro' is null)
      then 'Missing saved cost' end issue
  from public.orders o left join public.order_financial_records f on f.order_id=o.id
  where o.payment_status in ('paid','partially_refunded','refunded') and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 ), reviews as (
  select o.reference,a.changed_at,a.impact->'consumedDeltaMinor' amount
  from ironclad69.purchase_correction116a a join ironclad69.purchase_orders o on o.id=a.purchase_id
  where (a.impact->>'consumedUnits')::bigint>0 and not exists(select from ironclad69.purchase_reconciliation116a r where r.correction_id=a.id)
 )
 select jsonb_build_object('time',statement_timestamp(),
  'movementErrors',(select count(*) from problems),
  'movementIds',array(select component_id from problems order by component_id limit 30),
  'receiptErrors',(select count(*) from discrepancies),
  'receiptRefs',array(select reference from ironclad69.purchase_orders where id in (select id from discrepancies) order by reference limit 30),
  'reviews',array(select jsonb_build_object('ref',reference,'amount',amount) from reviews order by changed_at desc limit 30),
  'reviewCount',(select count(*) from reviews),
  'orders',array(select jsonb_build_object('id',id,'ref',reference,'issue',issue) from orders where issue is not null order by created_at desc limit 30),
  'orderCount',(select count(*) from orders where issue is not null),
  'market',(select count(*) from marketplace116a.issues where closed_at is null and env='production'),
  'inactive',array(select id from public.components where active is false order by id limit 1000)
 ) into summary;
 return summary;
end $checks$;
revoke all on function ironclad_v.history(jsonb,uuid),ironclad_v.checks() from public,anon,authenticated;
grant execute on function ironclad_v.history(jsonb,uuid),ironclad_v.checks() to authenticated;
create function public.ironclad69_history(p_body jsonb,p_request uuid) returns jsonb
language sql security invoker set search_path='' as $$select ironclad_v.history(p_body,p_request)$$;
create function public.ironclad69_checks() returns jsonb
language sql stable security invoker set search_path='' as $$select ironclad_v.checks()$$;
revoke all on function public.ironclad69_history(jsonb,uuid),public.ironclad69_checks() from public,anon,authenticated;
grant execute on function public.ironclad69_history(jsonb,uuid),public.ironclad69_checks() to authenticated;
notify pgrst,'reload schema';
commit;
