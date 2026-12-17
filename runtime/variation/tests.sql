-- The same SKU is valid on several listings. Only the rejected one gets
-- the alternate route. This acknowledgement belongs to the recorded job.
insert into public.components values('cde-022','Cap','CDE',true,true,100);
insert into public.inventory(component_id,quantity) values('cde-022',101);
insert into marketplace116.catalogue values
 ('128238107353','AI-CAP-CDE-225P-223J-200V-S01',null,'Single Capacitor','cde-022',1,null),
 ('128121206162','AI-CAP-CDE-225P-223J-200V-S01',null,null,'cde-022',1,null);
do $$
declare j uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); p jsonb; i jsonb; z jsonb; k text:='128238107353:AI-CAP-CDE-225P-223J-200V-S01';
begin
 insert into marketplace116a.jobs values(j,'Listing stock','running',now()+interval '2 minutes');
 select v into strict p from jsonb_array_elements(nexus_outbound(j,'fixture','read','{}')) v where v->>'key'=k;
 assert p->>'variantRoute'='false';
 i:=nexus_outbound(j,'fixture','attempt',p);
 update marketplace116a.provider_intent set attempted_at=now()-interval '20 minutes' where id=(i#>>'{}')::uuid;
 z:=jsonb_build_object('operation','Listing stock','held',1,'readings',jsonb_build_array(jsonb_build_object('key',k,'available',50,'expected',101)));
 insert into marketplace116.activity(env,action,data) values
  ('production','nexus-outbound',z||jsonb_build_object('job',gen_random_uuid())),
  ('production','nexus-stock-recheck',jsonb_build_object('job',r,'intent',i)),
  ('production','nexus-outbound',z||jsonb_build_object('job',r,'reasons','{"pending":1}'::jsonb));
 select v into strict p from jsonb_array_elements(nexus_outbound(j,'fixture','read','{}')) v where v->>'key'=k;
 assert p->>'canRecover'='false' and p->>'variantRoute'='false';
 update marketplace116.activity set data=jsonb_set(data,'{reasons}','{"ack-21916735":1}') where action='nexus-outbound' and data->>'job'=r::text;
 select v into strict p from jsonb_array_elements(nexus_outbound(j,'fixture','read','{}')) v where v->>'key'=k;
 assert p->>'canRecover'='true' and p->>'variantRoute'='true';
 assert (select count(*)=1 from jsonb_array_elements(nexus_outbound(j,'fixture','read','{}')) v where v->>'variantRoute'='true');
 p:=p||'{"observedAvailable":50}'::jsonb;
 assert nexus_outbound(j,'fixture','recover',p) is null;
 p:=p||'{"variantRead":"verified"}'::jsonb;
 assert nexus_outbound(j,'fixture','recover',p)=i;
 assert nexus_outbound(j,'fixture','recover',p) is null;
 assert nexus_outbound(j,'fixture','confirm',jsonb_build_object('id',i,'key',k,'receipt','101'))='true'::jsonb;
 assert (select count(*)=1 from marketplace116.activity where action='nexus-stock-variation');
end $$;
