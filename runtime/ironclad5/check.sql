do $$begin
 if has_function_privilege('anon','public.ironclad69_history(jsonb,uuid)','execute') or
    has_function_privilege('anon','public.ironclad69_checks()','execute')
 then raise exception 'anon access';end if;
 begin perform public.ironclad69_checks();raise exception 'actor bypass';exception when insufficient_privilege then null;end;
 begin perform public.ironclad69_history('{}',null);raise exception 'actor bypass';exception when insufficient_privilege then null;end;
end$$;
set test.actor='00000000-0000-4000-8000-000000000001';
select ironclad69.enrol('c'),ironclad69.enrol('r');
update ironclad69.batches set cost_minor=case when component_id='c' then 1300 else 245 end,
 evidence='Fixture receipt',cost_evidence_date=current_date;
insert into ironclad69.opening_evidence select id,cost_minor,cost_evidence_date,evidence from ironclad69.batches;
select ironclad69.change_qty('t',0,10,'adjustment','Fixture',auth.uid(),gen_random_uuid());
select ironclad69.change_qty('t',10,2,'adjustment','Fixture',auth.uid(),gen_random_uuid());
select ironclad69.change_qty('s',0,3,'adjustment','Fixture',auth.uid(),gen_random_uuid());
select public.ironclad_foundry('save','{"output":"t","version":0,"capacitor":"c","resistor":"r"}');
select public.ironclad_foundry('save','{"output":"s","version":0,"capacitor":"c","capOnly":true}');
do $test$
declare body jsonb:='{"output":"t","version":1,"quantity":10,"remaining":2,"finished":2,"counts":{"c":3,"r":0},"evidence":"Fixture count"}';
 req uuid:=gen_random_uuid(); plan jsonb; saved jsonb; n int; bad jsonb; original jsonb;
begin
 select jsonb_agg(o) into original from public.orders o;
 body:=body||jsonb_build_object('batch',(select id from ironclad69.batches where component_id='t'));
 select count(*) into n from ironclad69.movements;
 foreach bad in array array['{"finished":0}'::jsonb,'{"quantity":2}','{"counts":{"c":3}}','{"counts":{"r":1,"c":3}}','{"evidence":""}','{"version":0}','{"remaining":10}'] loop
  begin perform public.ironclad69_history(body||bad,null);raise exception 'accepted invalid input %',bad;
  exception when others then if sqlerrm like 'accepted invalid%' then raise;end if;end;
 end loop;
 insert into dominion79.holds values(gen_random_uuid(),'held');
 insert into dominion79.hold_lines select order_id,'c',1,'{}' from dominion79.holds;
 begin perform public.ironclad69_history(body,null);raise exception 'accepted held';
 exception when others then if sqlerrm not like 'Loose counts%' then raise;end if;end;
 update dominion79.holds set state='released';
 plan:=public.ironclad69_history(body,null);
 if (plan->>'used')::int<>8 or (plan->>'unitMicro')::int<>1245000 or n<>(select count(*) from ironclad69.movements) then raise exception 'preview %',plan;end if;
 body:=body||jsonb_build_object('stamp',plan->>'stamp','confirm',true);
 update ironclad69.tracking set revision=revision+1 where component_id='r';
 begin perform public.ironclad69_history(body,req);raise exception 'stale';exception when serialization_failure then null;end;
 body:=body||jsonb_build_object('stamp',public.ironclad69_history(body,null)->>'stamp');
 saved:=public.ironclad69_history(body,req);
 if public.ironclad69_history(body,req)->>'replayed' is distinct from 'true' then raise exception 'retry';end if;
 begin perform public.ironclad69_history(body,gen_random_uuid());raise exception 'duplicate';
 exception when others then if sqlerrm not like 'Select an unpriced%' then raise;end if;end;
 if (select count(*) from ironclad69.movements where source=req)<>3 or
    (select array_agg(quantity order by component_id) from public.inventory)<>array[3,0,3,2]::bigint[]
    or ironclad69.weighted_pool('t')<>'{"units":2,"costedUnits":2,"knownValueMinor":249,"unitMicro":1245000}'::jsonb
    or (select jsonb_agg(o) from public.orders o)<>original then raise exception 'stock or order mismatch';end if;
 body:=jsonb_build_object('batch',(select id from ironclad69.batches where component_id='s'),'output','s','version',1,'quantity',3,'remaining',3,'finished',3,'counts',jsonb_build_object('c',0),'evidence','Fixture counted');
 plan:=public.ironclad69_history(body,null);
 perform public.ironclad69_history(body||jsonb_build_object('stamp',plan->>'stamp','confirm',true),gen_random_uuid());
 if ironclad69.weighted_pool('s')->>'costedUnits'<>'3' or (select quantity from public.inventory where component_id='c')<>0 then raise exception 'single';end if;
 if not public.ironclad69_checks() @> '{"movementErrors":0,"receiptErrors":0,"orderCount":1}' then raise exception 'audit %',public.ironclad69_checks();end if;
end $test$;
set role authenticated;
select public.ironclad69_checks();
reset role;
