-- Only run in the empty synthetic database.
create function public.must_fail(a text,p jsonb,reason text) returns void language plpgsql as $$
begin
 begin perform public.masterwork_bench(a,p);
 exception when others then if position(reason in sqlerrm)>0 then return; else raise; end if; end;
 raise exception 'Expected rejection of % (%)',a,reason;
end $$;
do $check$
declare
 o uuid:=gen_random_uuid(); ref uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 u uuid; r uuid; members jsonb:='[]'; data jsonb; doc jsonb; pair jsonb; t jsonb; passed jsonb; failed jsonb;
begin
 assert not has_function_privilege('anon','public.masterwork_bench(text,jsonb)','EXECUTE');
 assert not has_schema_privilege('authenticated','masterwork','USAGE');
 assert not has_table_privilege('authenticated','masterwork.records','SELECT');
 assert not has_function_privilege('anon','public.masterwork_promotions()','EXECUTE');
 begin perform public.masterwork_bench('used','{}');raise exception 'Unauthorised';
 exception when insufficient_privilege then null;end;
 perform set_config('fixture.member',gen_random_uuid()::text,true);
 insert into public.orders values(o,'SAMPLE','paid','pending','[
 {"name":"Matched parts","type":"component","quantity":2,"snapshot":{"componentId":"cap"}},
 {"name":"Harness","type":"kit","quantity":1,"snapshot":{"family":"les-paul","configuration":{"wiring":"60s","neckCap":"cde-022","bridgeCap":"cde-022","bleed":"none"},"stockRequirements":[{"componentId":"cap","quantity":2}]}},
 {"name":"Pot","type":"component","quantity":1,"productId":"pot"}]',now(),'PRIVATE-FIXTURE');
 insert into public.components values ('cap','Sample Orange Drop');
 insert into ironclad69.batches values (b,'cap');
 insert into ironclad69.sets values (ref,'cap',200,'allocated');
 insert into artificer120.sessions values(s,b,'{"nominalEntered":"0.022","nominalUnit":"µF"}',5,3,'LCR');
 for i in 1..3 loop
  u:=gen_random_uuid();r:=gen_random_uuid();
  insert into ironclad69.measurements values(u,b,'accepted');
  insert into artificer120.readings values(r,u,s,(21.7+i/10.0)::text,'nF',21700+i*100,'pass',now());
  insert into artificer120.current_reading values(u,r);
  if i<3 then
   members:=members||jsonb_build_array(jsonb_build_object('unit',u,'reading',r,'batchCostMinor',400));
   insert into ironclad69.set_members values(ref,u,true);
  end if;
 end loop;
 insert into artificer120.set_evidence values(ref,jsonb_build_object('members',members,'spreadPercent',0.4587156));
 data:=jsonb_build_object('order',o,'version',now(),'line',1,'request',gen_random_uuid(),'confirmed',true,'target',ref,
    'readings',jsonb_build_array(members#>'{0,reading}',members#>'{1,reading}'));
 insert into watchtower_b.test_orders values(o);
 perform public.must_fail('order',data,'eligible paid');delete from watchtower_b.test_orders;
 insert into marketplace116a.order_archive values(o);
 perform public.must_fail('order',data,'eligible paid');delete from marketplace116a.order_archive;
 update public.orders set payment_status='refunded';
 perform public.must_fail('order',data,'eligible paid');update public.orders set payment_status='paid';
 doc:=public.masterwork_bench('order',data);
 assert doc::text not like '%PRIVATE%' and doc#>>'{lines,1,wiring}'='60s';
 perform public.must_fail('link',data||'{"version":null}','Order changed');
 perform public.must_fail('link',data||'{"line":3}','quantity');
 perform public.must_fail('link',data||'{"readings":[]}','Readings changed');
 perform public.must_fail('link',data||'{"confirmed":false}','Confirm');
 perform public.must_fail('proof',jsonb_build_object('target',members#>>'{0,unit}'),'accepted');
 insert into dominion79.active_units values(u,gen_random_uuid());
 perform public.must_fail('proof',jsonb_build_object('target',u),'accepted');delete from dominion79.active_units;
 update ironclad69.measurements set quality='quarantined';
 perform public.must_fail('link',data,'accepted');update ironclad69.measurements set quality='accepted';
 update ironclad69.sets set state='released';
 perform public.must_fail('link',data,'accepted');update ironclad69.sets set state='allocated';
 pair:=public.masterwork_bench('link',data);
 assert pair::text not like '%Cost%' and jsonb_array_length(pair#>'{proof,members}')=2;
 assert pair=public.masterwork_bench('link',data);
 perform public.must_fail('link',data||'{"line":3}','conflict');
 perform public.must_fail('link',data||jsonb_build_object('request',gen_random_uuid()),'accepted');
 data:=data||jsonb_build_object('target',u,'readings',jsonb_build_array(r),'request',gen_random_uuid());
 perform public.must_fail('link',data,'quantity');
 perform public.masterwork_bench('link',data||'{"line":2,"slot":1}');
 assert (select count(*) from masterwork.bags)=3;
 t:=jsonb_build_object('order',o,'version',now(),'request',gen_random_uuid())||'{"line":2,"slot":1,"confirmed":true,"serial":"MW-01","instrument":"TEST-01",
  "circuit":{"wiring":"60s","neckCap":"0.022","bridgeCap":"0.022","bleed":"none"},
  "checks":{"spec":"pass","joints":"pass","ground":"pass","isolation":"pass","neck":"pass","bridge":"pass","output":"pass","sweep":"pass"}}'::jsonb;
 perform public.must_fail('test',t#-'{checks,neck}','eight');
 perform public.must_fail('test',jsonb_set(t,'{circuit,wiring}','"50s"'),'Verify');
 perform public.must_fail('test',jsonb_set(t,'{checks,neck}','"fail"'),'Describe');
 failed:=public.masterwork_bench('test',jsonb_set(t,'{checks,neck}','"fail"')||'{"note":"Repair neck termination"}');
 assert failed->>'pass'='false';
 t:=t||jsonb_build_object('request',gen_random_uuid());
 perform public.must_fail('test',t,'latest');
 passed:=public.masterwork_bench('test',t||jsonb_build_object('previous',failed->'id'));
 assert passed->>'pass'='true' and passed->>'serial'='MW-01';
 assert jsonb_array_length(public.masterwork_bench('history',t))=2;
 t:=t||jsonb_build_object('request',gen_random_uuid());
 perform public.must_fail('test',t||'{"serial":"OTHER"}','already linked');
 update public.orders set status='completed';
 perform public.must_fail('test',t,'closed');
 assert jsonb_array_length(public.masterwork_bench('order',data)->'records')=4;
 assert jsonb_array_length(public.masterwork_promotions())=0;
 insert into masterwork.promotions(day,impressions,clicks,fees_minor,attributed_minor,sales) values(current_date-1,20,5,22,100,1);
 assert public.masterwork_promotions()#>>'{0,clicks}'='5';
end $check$;
