CREATE OR REPLACE FUNCTION ironclad69.constituent_projection(items jsonb, traces jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare item jsonb; part record; trace jsonb; rows jsonb; costs jsonb:='[]'; pos integer:=0; q integer;
 total numeric; used bigint; wanted bigint; part_cost numeric; complete boolean; verified boolean; minor bigint; identity text;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)>100 or jsonb_typeof(traces) is distinct from 'array'
  or jsonb_array_length(traces)>1000 or octet_length(traces::text)>500000 then raise exception 'Constituent projection exceeds bounds';end if;
 for item in select value from jsonb_array_elements(items) loop
  if item->>'type' in ('assembly','kit') then
   q:=ironclad69.integer(item->'quantity',1,99);total:=0;complete:=true;verified:=true;
   if jsonb_typeof(item#>'{snapshot,stockRequirements}') is distinct from 'array' or jsonb_array_length(item#>'{snapshot,stockRequirements}') not between 1 and 100 then
    pos:=pos+1;continue;end if;
   for part in select value->>'componentId' component,sum(ironclad69.integer(value->'quantity',1,10000)) quantity
    from jsonb_array_elements(item#>'{snapshot,stockRequirements}') group by value->>'componentId' loop
    wanted:=part.quantity*q;used:=0;part_cost:=0;
    select coalesce(jsonb_agg(value order by value->>'batch_id'),'[]') into rows from jsonb_array_elements(traces)
     where value->>'line_index'=pos::text and value->>'component_id'=part.component;
    for trace in select value from jsonb_array_elements(rows) loop
     used:=used+ironclad69.integer(trace->'quantity',1,10000);
     part_cost:=part_cost+ironclad69.integer(trace->'batch_total_minor',0,1000000000000)::numeric*ironclad69.integer(trace->'quantity',1,10000)/ironclad69.integer(trace->'batch_quantity',1,1000000000);
     if trace->>'basis' is distinct from 'verified_physical_trace' then verified:=false;end if;
    end loop;
    if used<>wanted then complete:=false;end if;
    total:=total+part_cost;
   end loop;
   -- Extra or duplicated identities invalidate attribution instead of silently inflating costs.
   if exists(select from jsonb_array_elements(traces) t where t->>'line_index'=pos::text and not exists
    (select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') p where p->>'componentId'=t->>'component_id')) then complete:=false;end if;
   if complete and total<=1000000000000 then
    minor:=round(total);identity:=encode(sha256(convert_to(items::text||traces::text||pos::text,'UTF8')),'hex');
    costs:=costs||jsonb_build_array(jsonb_build_object('line_index',pos,'component_id',coalesce(item->>'productId',item#>>'{snapshot,assemblyId}',''),
     'quantity',q,'batch_id','constituents:'||identity,'batch_total_minor',minor,'batch_quantity',q,'line_cost_minor',minor,
     'basis',case when verified then 'verified_physical_trace' else 'allocated_batch' end,
     'evidence',case when verified then 'Saved BOM and immutable constituent batch trace' else 'Saved BOM and recorded batch allocation; physical trace unverified' end));
   end if;
  end if;
  pos:=pos+1;
 end loop;
 return costs;
end $function$

