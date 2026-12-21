insert into public.components values('c','CAP','1 nF','capacitors'),('r','RES','150 kΩ','resistors'),('t','TB','Parallel','treble-bleeds'),('s','TC','Single','treble-bleeds');
insert into public.inventory(component_id,quantity) values('c',30),('r',8),('t',3),('s',0);
insert into public.admin_members values('00000000-0000-4000-8000-000000000001');
do $$begin
 if has_function_privilege('anon','public.ironclad_foundry(text,jsonb,uuid)','execute') then raise exception 'anonymous grant';end if;
 begin perform public.ironclad_foundry('list');raise exception 'actor bypass';exception when insufficient_privilege then null;end;
end$$;
set test.actor='00000000-0000-4000-8000-000000000001';
select ironclad69.enrol('c'),ironclad69.enrol('r'),ironclad69.enrol('t');
update ironclad69.batches set cost_minor=case when component_id='c' then 100 else 20 end,
 evidence='Supplier receipt',cost_evidence_date=current_date where component_id in ('c','r');
insert into ironclad69.opening_evidence select id,cost_minor,cost_evidence_date,evidence from ironclad69.batches where cost_minor is not null;
insert into dominion79.holds values(gen_random_uuid(),'held');
insert into dominion79.hold_lines select order_id,'r',2,'{}' from dominion79.holds;
do $tests$
declare draft jsonb:='{"output":"t","version":1,"quantity":3,"capWaste":1,"note":"Trim damage"}';
 plan jsonb; saved jsonb; req uuid:=gen_random_uuid(); before_count int; unknown jsonb;
begin
 select count(*) into before_count from ironclad69.movements;
 perform public.ironclad_foundry('save','{"output":"t","version":0,"capacitor":"c","resistor":"r"}');
 begin perform public.ironclad_foundry('save','{"output":"t","version":1,"capacitor":"r","resistor":"c"}');raise exception 'invalid parts';
 exception when others then if sqlerrm not like 'Choose separate%' then raise;end if;end;
 plan:=public.ironclad_foundry('preview',draft);
 if plan->>'max'<>'6' or plan->>'unitMicro'<>'58333' or before_count<>(select count(*) from ironclad69.movements) then raise exception 'preview, holds or cost %',plan;end if;
 draft:=draft||jsonb_build_object('stamp',plan->>'stamp');
 saved:=public.ironclad_foundry('make',draft,req);
 if (public.ironclad_foundry('make',draft,req)->>'replayed')::boolean is not true then raise exception 'retry';end if;
 begin perform public.ironclad_foundry('make',draft,gen_random_uuid());raise exception 'stale';exception when serialization_failure then null;end;
 begin perform public.ironclad_foundry('make',draft||'{"quantity":4}',req);raise exception 'reused';exception when others then if sqlerrm not like 'This reference%' then raise;end if;end;
 if (select array_agg(quantity order by component_id) from public.inventory)<>array[26,5,0,6]::bigint[]
  or (select count(*) from ironclad69.movements where source=req)<>3 or
  ironclad69.weighted_pool('t')<>'{"units":6,"costedUnits":3,"knownValueMinor":17,"unitMicro":58333}'::jsonb
 then raise exception 'Transfer failed %',ironclad69.weighted_pool('t');end if;
 draft:=draft||'{"quantity":4}';
 plan:=public.ironclad_foundry('preview',draft);
 begin perform public.ironclad_foundry('make',draft||jsonb_build_object('stamp',plan->>'stamp'),gen_random_uuid());raise exception 'overdraw';
 exception when others then if sqlerrm not like 'Insufficient%' then raise;end if;end;
 -- One finished pair sold, no second consumption of the parts.
 update public.inventory set quantity=quantity-2 where component_id='t';
 if (select array_agg(quantity order by component_id) from public.inventory)<>array[26,5,0,4]::bigint[] then raise exception 'pair';end if;
 perform public.ironclad_foundry('save','{"output":"s","version":0,"capacitor":"c","capOnly":true}');
 update public.inventory set quantity=quantity+1 where component_id='c';
 unknown:='{"output":"s","version":1,"quantity":1}';
 plan:=public.ironclad_foundry('preview',unknown);
 if plan->>'unitMicro' is not null then raise exception 'mixed cost';end if;
 unknown:=unknown||jsonb_build_object('stamp',plan->>'stamp');
 begin perform public.ironclad_foundry('make',unknown,gen_random_uuid());raise exception 'unknown accepted';
 exception when others then if sqlerrm not like 'Acknowledge%' then raise;end if;end;
 perform public.ironclad_foundry('make',unknown||'{"acceptUnknown":true}',gen_random_uuid());
 if ironclad69.weighted_pool('s')->>'costedUnits'<>'0' then raise exception 'false cost';end if;
 if jsonb_array_length(public.ironclad_foundry('list')->'history')<>2 then raise exception 'history';end if;
end $tests$;
-- Simulate a failed final write after both deductions.
create function public.reject_output() returns trigger language plpgsql as $$begin if new.component_id='t' then raise exception 'injected failure';end if;return new;end$$;
create trigger late_fail before update on public.inventory for each row execute function public.reject_output();
do $$declare d jsonb:='{"output":"t","version":1,"quantity":1,"acceptUnknown":true}';begin
 begin perform public.ironclad_foundry('make',d||jsonb_build_object('stamp',public.ironclad_foundry('preview',d)->>'stamp'),gen_random_uuid());
 exception when others then if sqlerrm<>'injected failure' then raise;end if;end;
 if (select array_agg(quantity order by component_id) from public.inventory)<>array[26,5,1,4]::bigint[] then raise exception 'partial stock';end if;
end$$;
drop trigger late_fail on public.inventory;
