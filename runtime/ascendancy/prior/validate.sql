CREATE OR REPLACE FUNCTION overseer_delivery.validate(c jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m jsonb; r jsonb; seen text[]:=array[]::text[]; key text; b timestamptz; e timestamptz;
begin
 if jsonb_typeof(c) is distinct from 'object' or octet_length(c::text)>12000
 or c-array['methods','freeEnabled','freeThreshold','promo','overrides']<>'{}'
 or jsonb_typeof(c->'freeEnabled') is distinct from 'boolean'
 or jsonb_typeof(c->'methods') is distinct from 'array'
 or jsonb_typeof(c->'overrides') is distinct from 'array' then
  raise exception 'Invalid delivery configuration' using errcode='22023';
 end if;
 if jsonb_array_length(c->'methods') not between 1 and 5 or jsonb_array_length(c->'overrides')>30 then
  raise exception 'Configure one to five methods and at most thirty product rules.' using errcode='22023';
 end if;
 if overseer_delivery.number(c->'freeThreshold',1000000)<1 then
  raise exception 'Free delivery threshold must be positive.' using errcode='22023';
 end if;
 for m in select value from jsonb_array_elements(c->'methods') loop
  key:=m->>'id';
  if jsonb_typeof(m) is distinct from 'object' or m-array['id','name','description','price','dispatchDays','deliveryDays','minOrder','minUnits']<>'{}'
   or coalesce(key,'') !~ '^[a-z][a-z0-9-]{1,20}$' or key=any(seen)
   or coalesce(length(btrim(m->>'name')),0) not between 1 and 60
   or coalesce(length(btrim(m->>'description')),0) not between 1 and 180
   or m->>'name' ~ '[[:cntrl:]]' or m->>'description' ~ '[[:cntrl:]]'
   then raise exception 'Invalid delivery method, name or description' using errcode='22023'; end if;
  seen:=array_append(seen,key);
  perform overseer_delivery.number(m->'price',99999),overseer_delivery.number(m->'dispatchDays',60),
    overseer_delivery.number(m->'deliveryDays',60),overseer_delivery.number(m->'minOrder',1000000),overseer_delivery.number(m->'minUnits',600);
  if cardinality(seen)=1 and (m->>'minOrder'<>'0' or m->>'minUnits'<>'0') then
   raise exception 'The first method must always be available.' using errcode='22023';
  end if;
 end loop;
 seen:=array[]::text[];
 for r in select value from jsonb_array_elements(c->'overrides') loop
  key:=r->>'productId';
  if jsonb_typeof(r) is distinct from 'object' or r-array['productId','minUnits','price']<>'{}'
   or coalesce(key,'') !~ '^[A-Za-z0-9_-]{1,120}$' or key=any(seen)
   or not (exists(select from public.components where id=key) or exists(select from public.assemblies where id=key))
   then raise exception 'Unknown or repeated product in delivery override' using errcode='22023'; end if;
  seen:=array_append(seen,key);
  if overseer_delivery.number(r->'minUnits',600)<1 then raise exception 'Override quantity must be positive' using errcode='22023'; end if;
  perform overseer_delivery.number(r->'price',99999);
 end loop;
 if c->'promo' is not null and c->'promo'<>'null' then
  if jsonb_typeof(c->'promo') is distinct from 'object' or (c->'promo')-array['start','end']<>'{}'
   or coalesce(c#>>'{promo,start}','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$'
   or coalesce(c#>>'{promo,end}','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$' then
   raise exception 'Promotion requires a valid start and end.' using errcode='22023'; end if;
  b:=(c#>>'{promo,start}')::timestamptz;e:=(c#>>'{promo,end}')::timestamptz;
  if e<=b or e-b>interval '90 days' then raise exception 'Promotion must end after it starts and within 90 days.' using errcode='22023'; end if;
 end if;
end $function$
