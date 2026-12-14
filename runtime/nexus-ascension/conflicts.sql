begin;
do $body$
declare target record; src text; needle text; n integer;
begin
 for target in select * from (values
 ('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)',array['Order scope changed. Reload','Evidence changed. Reload']),
 ('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)',array['Financial request outcome is unresolved','Financial revision changed']),
 ('eclipse_finance.check_recorded_costs(uuid,jsonb)',array['Recorded fulfilment evidence changed. Reload before saving.'])
 ) t(signature,messages) loop
 src:=pg_get_functiondef(target.signature::regprocedure);
 foreach needle in array target.messages loop
  needle:='raise exception '||quote_literal(needle)||' using errcode=''40001''';
  if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Conflict patch source mismatch: %',target.signature; end if;
  src:=replace(src,needle,replace(needle,'''40001''','''PT409'''));
 end loop;
 execute src;
 end loop;
end $body$;
commit;
