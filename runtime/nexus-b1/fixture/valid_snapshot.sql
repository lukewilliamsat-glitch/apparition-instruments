CREATE OR REPLACE FUNCTION eclipse_finance.valid_snapshot(p_document jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare snap jsonb:=p_document->'fulfilmentSnapshot'; item jsonb; total bigint:=0; ids text[]:='{}'; key text;
begin
 if snap is null then return;end if;
 perform public.command63_finance_keys(snap,array['presetId','presetName','libraryRevision','items']);
 if not eclipse_finance.item_id(snap->>'presetId') then raise exception 'Invalid preset snapshot' using errcode='22023';end if;
 perform public.command63_finance_text(snap->'presetName',60,true);
 perform eclipse_finance.whole(snap->'libraryRevision',0,99999999);
 if jsonb_typeof(snap->'items') is distinct from 'array' or jsonb_array_length(snap->'items') not between 1 and 20 then
  raise exception 'Invalid snapshot item count' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(snap->'items') loop
  perform public.command63_finance_keys(item,array['id','name','unitMinor','quantity']);
  key:=item->>'id';if not eclipse_finance.item_id(key) or key=any(ids) then
   raise exception 'Invalid or duplicate snapshot item' using errcode='22023';end if;
  ids:=array_append(ids,key);perform public.command63_finance_text(item->'name',60,true);
  total:=total+eclipse_finance.whole(item->'unitMinor',0,99999)::bigint*eclipse_finance.whole(item->'quantity',1,99);
 end loop;
 if total is distinct from public.command63_finance_number(p_document#>'{costs,packaging,minor}',true)
  or coalesce(p_document#>>'{costs,packaging,state}','') not in ('estimated','confirmed') then
  raise exception 'Packaging total and evidence must match the snapshot' using errcode='22023';end if;
end $function$

