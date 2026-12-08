create schema artificer120;
revoke all on schema artificer120 from public,anon,authenticated;

alter table ironclad69.measurements alter column nominal_ohm drop not null,
 alter column resistance_ohm drop not null;
create table artificer120.sessions (
 id uuid primary key,
 batch uuid not null references ironclad69.batches(id),
 actor uuid not null,
 kind text not null check(kind in ('capacitance','resistance')),
 nominal numeric not null check(nominal>0),
 tolerance numeric not null check(tolerance between 0 and 100),
 criteria numeric not null check(criteria between 0 and 100),
 identity jsonb not null,
 expected int not null check(expected between 1 and 250),
 instrument text not null,
 method text not null,
 conditions text not null,
 created_at timestamptz not null default now(),
 completed_at timestamptz
);
create table artificer120.readings (
 id uuid primary key,
 unit uuid not null references ironclad69.measurements(id),
 session uuid not null references artificer120.sessions(id),
 actor uuid not null,
 entered text not null,
 unit_symbol text not null,
 canonical numeric not null check(canonical>0),
 decision text not null check(decision in ('pass','outside','quarantined','retest','rejected','exception')),
 reason text not null,
 measured_at timestamptz not null default now()
);
create index on artificer120.readings(unit,measured_at desc,id desc);
create index on artificer120.readings(session);
create table artificer120.current_reading(Unit uuid primary key references ironclad69.measurements(id),
 reading uuid not null unique references artificer120.readings(id));
create table artificer120.set_evidence(
 id uuid primary key references ironclad69.sets(id),
 actor uuid not null,
 basis jsonb not null
);
create table artificer120.requests(
 id uuid primary key,actor uuid not null,action text not null,data jsonb not null,result jsonb not null
);
alter table artificer120.sessions enable row level security;
alter table artificer120.readings enable row level security;
alter table artificer120.current_reading enable row level security;
alter table artificer120.set_evidence enable row level security;
alter table artificer120.requests enable row level security;
revoke all on all tables in schema artificer120 from public,anon,authenticated;

create function artificer120.quantity(value text, symbol text, kind text)
returns numeric language plpgsql immutable set search_path='' as $$
declare factor numeric; result numeric;
begin
 if coalesce(value,'') !~ '^[0-9]{1,12}(\.[0-9]{1,9})?$' then
  raise exception 'Enter a positive decimal measurement' using errcode='22023';end if;
 factor:=case when kind='capacitance' then case symbol when 'pF' then 1 when 'nF' then 1000 when 'µF' then 1000000 end
    when kind='resistance' then case symbol when 'Ω' then 1 when 'kΩ' then 1000 when 'MΩ' then 1000000 end end;
 result:=value::numeric*factor;
 if result is null or result<=0 or result>1000000000000 then raise exception 'Invalid unit or measurement range' using errcode='22023';end if;
 return result;
end
$$;

create function public.artificer120_admin(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='12s' as $$
#variable_conflict use_variable
declare
 member uuid:=ironclad69.actor();
 request_id uuid;
 original artificer120.requests%rowtype;
 result jsonb;
 session_row artificer120.sessions%rowtype;
 reading artificer120.readings%rowtype;
 stock ironclad69.batches%rowtype;
 part public.components%rowtype;
 unit_id uuid;
 reading_id uuid;
 session_id uuid;
 set_id uuid;
 ids uuid[];
 component text;
 quantity_kind text;
 entered text;
 symbol text;
 actual numeric;
 nominal numeric;
 tolerance numeric;
 criteria numeric;
 decision text;
 reason text;
 slot_no int;
 needed int;
 recorded int;
 spread_min numeric;
 spread_max numeric;
 members jsonb;
begin
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>12000 then
  raise exception 'Invalid ARTIFICER request' using errcode='22023'; end if;
 if p_action='catalogue' then
  return (select coalesce(jsonb_agg(to_jsonb(c)),'[]') from (
   select p.id,p.name,p.sku,p.category,p.manufacturer,p.specs,i.quantity,
    (select coalesce(jsonb_agg(to_jsonb(batch)),'[]') from (
      select b.id,b.origin,b.lot,b.remaining,b.received_at,
       (select count(*) from ironclad69.measurements m where m.batch_id=b.id and m.quality<>'retired') registered
      from ironclad69.batches b where b.component_id=p.id and b.remaining>0 order by b.received_at desc,b.id limit 30
     ) batch) batches
   from public.components p join public.inventory i on i.component_id=p.id and i.stock_unit='item'
   where p.category in ('capacitors','potentiometers') order by p.category,p.name limit 150
  ) c);
 elsif p_action='register' then
  return jsonb_build_object(
   'sessions',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from
      (select s.id,s.actor,s.batch,s.kind,s.nominal::text nominal,s.tolerance::text tolerance,s.criteria::text criteria,s.identity,s.expected,s.instrument,s.method,s.conditions,s.created_at,s.completed_at,b.component_id,p.name,(select count(distinct r.unit) from artificer120.readings r where r.session=s.id) recorded
       from artificer120.sessions s join ironclad69.batches b on b.id=s.batch join public.components p on p.id=b.component_id
       where coalesce(p_data->>'component','') in ('',b.component_id)
       order by s.created_at desc,s.id limit 40) s),
   'units',(select coalesce(jsonb_agg(to_jsonb(u)),'[]') from
      (select m.id,m.batch_id,b.component_id,p.name,s.kind,s.nominal::text nominal,s.tolerance,s.criteria,s.identity,r.entered,r.unit_symbol,
        r.canonical::text canonical,r.id reading,r.decision,m.quality,r.measured_at,
        (select sm.set_id from ironclad69.set_members sm where sm.unit_id=m.id and sm.active) as "setId",
        exists(select 1 from dominion79.active_units a where a.unit_id=m.id) reserved
       from artificer120.current_reading h join artificer120.readings r on r.id=h.reading
       join artificer120.sessions s on s.id=r.session join ironclad69.measurements m on m.id=h.unit
       join ironclad69.batches b on b.id=m.batch_id join public.components p on p.id=b.component_id
       where coalesce(p_data->>'component','') in ('',b.component_id)
       and (p_data->>'batch' is null or b.id=(p_data->>'batch')::uuid)
       and coalesce(p_data->>'quality','') in ('',r.decision)
       order by r.measured_at desc,m.id limit 250) u),
   'sets',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from
      (select s.id,s.component_id,p.name,s.state,s.tolerance_bp,e.basis,s.created_at
       from artificer120.set_evidence e join ironclad69.sets s on s.id=e.id join public.components p on p.id=s.component_id
       where coalesce(p_data->>'component','') in ('',s.component_id) order by s.created_at desc,s.id limit 100) z)
  );
 elsif p_action='history' then
  return (select coalesce(jsonb_agg(to_jsonb(r)),'[]') from (select h.id,h.entered,h.unit_symbol,h.decision,h.reason,h.measured_at,h.actor
   from artificer120.readings h where h.unit=(p_data->>'unit')::uuid order by h.measured_at desc,h.id limit 100) r);
 end if;

 request_id:=(p_data->>'request')::uuid;
 if request_id is null then raise exception 'A request identifier is required' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(request_id::text,120));
 select * into original from artificer120.requests q where q.id=request_id;
 if found then
  if (original.actor,original.action,original.data) is distinct from (member,p_action,p_data) then
   raise exception 'Request identifier already used' using errcode='23505';end if;
  return original.result;
 end if;
 if p_action='start' then
  select * into strict part from public.components where id=p_data->>'component';
  quantity_kind:=case part.category when 'capacitors' then 'capacitance' when 'potentiometers' then 'resistance' end;
  nominal:=artificer120.quantity(p_data->>'nominal',p_data->>'symbol',quantity_kind);
  if coalesce(p_data->>'tolerance','') !~ '^[0-9]{1,3}(\.[0-9]{1,3})?$'
    or coalesce(p_data->>'criteria','') !~ '^[0-9]{1,3}(\.[0-9]{1,3})?$'
    or coalesce(p_data->>'expected','') !~ '^[0-9]{1,3}$' then
   raise exception 'Enter bounded tolerance, selection criteria and session quantity' using errcode='22023';end if;
  needed:=(p_data->>'expected')::int;
  perform dominion79.locks(jsonb_build_object(part.id,1));
  if p_data->>'batch' is null then
   perform ironclad69.enrol(part.id);
   select * into stock from ironclad69.batches where component_id=part.id and origin='opening' and remaining>0
    order by received_at,id limit 1;
  else
   select * into stock from ironclad69.batches where id=(p_data->>'batch')::uuid and component_id=part.id;
  end if;
  if stock.id is null or needed>stock.remaining-(select count(*) from ironclad69.measurements m
    where m.batch_id=stock.id and m.quality<>'retired') then
   raise exception 'There are not enough unregistered units in this batch' using errcode='23514';end if;
  if length(coalesce(p_data->>'instrument',''))>120 or length(coalesce(p_data->>'method',''))>200
    or length(coalesce(p_data->>'conditions',''))>240 then raise exception 'Session notes are too long' using errcode='22023';end if;
  insert into artificer120.sessions(id,batch,actor,kind,nominal,tolerance,criteria,identity,expected,instrument,method,conditions)
   values(request_id,stock.id,member,quantity_kind,nominal,(p_data->>'tolerance')::numeric,(p_data->>'criteria')::numeric,
    jsonb_build_object('sku',part.sku,'manufacturer',part.manufacturer,'specs',part.specs,'nominalEntered',p_data->>'nominal','nominalUnit',p_data->>'symbol'),
    needed,coalesce(p_data->>'instrument',''),coalesce(p_data->>'method',''),coalesce(p_data->>'conditions',''));
  result:=jsonb_build_object('id',request_id);
 elsif p_action in ('measure','retest','qc','finish') then
  if p_action in ('retest','qc') then
   unit_id:=(p_data->>'unit')::uuid;
   select r.* into strict reading from artificer120.current_reading h join artificer120.readings r on r.id=h.reading where h.unit=unit_id;
   session_id:=reading.session;
  else
   session_id:=(p_data->>'session')::uuid;
  end if;
  select * into strict session_row from artificer120.sessions q where q.id=session_id for update;
  select * into strict stock from ironclad69.batches where id=session_row.batch;
  perform dominion79.locks(jsonb_build_object(stock.component_id,1));
  select * into strict stock from ironclad69.batches where id=session_row.batch;
  select count(distinct r.unit) into recorded from artificer120.readings r where r.session=session_id;
  if p_action='finish' then
   if recorded<>session_row.expected then raise exception 'Complete the planned measurements first' using errcode='23514';end if;
   update artificer120.sessions set completed_at=coalesce(completed_at,now()) where id=session_id;
   result:=jsonb_build_object('completed',true);
  else
   if p_action='measure' then
    if session_row.completed_at is not null or recorded>=session_row.expected or stock.remaining<=
      (select count(*) from ironclad69.measurements where batch_id=stock.id and quality<>'retired') then
     raise exception 'This session is full or unregistered stock is unavailable' using errcode='23514';end if;
    unit_id:=request_id;
   else
    if reading.id is distinct from (p_data->>'expectedReading')::uuid
      or not exists(select 1 from artificer120.current_reading where unit=unit_id and current_reading.reading=reading.id) then
     raise exception 'The reading changed. Reload the unit before editing.' using errcode='40001';end if;
    if exists(select from ironclad69.set_members sm where sm.unit_id=unit_id and sm.active)
      or exists(select from dominion79.active_units where active_units.unit_id=unit_id)
      or exists(select from ironclad69.measurements where id=unit_id and quality='retired') then
     raise exception 'Release the set or reservation before changing this unit' using errcode='23514';end if;
   end if;
   reason:=coalesce(btrim(p_data->>'reason'),'');
   if length(reason)>500 or (p_action<>'measure' and length(reason)<3) then raise exception 'Supply a short QC or retest reason' using errcode='22023';end if;
   if p_action='qc' then
    entered:=reading.entered; symbol:=reading.unit_symbol; actual:=reading.canonical;
    decision:=p_data->>'decision';
    if decision is null or decision not in ('quarantined','retest','rejected','exception','pass') then raise exception 'Select a QC resolution' using errcode='22023';end if;
   else
    entered:=p_data->>'value'; symbol:=p_data->>'symbol';
    actual:=artificer120.quantity(entered,symbol,session_row.kind);
    decision:=case when abs(actual-session_row.nominal)*100<=session_row.nominal*least(session_row.tolerance,session_row.criteria)
     then 'pass' else 'outside' end;
   end if;
   if decision='pass' and abs(actual-session_row.nominal)*100>session_row.nominal*least(session_row.tolerance,session_row.criteria)
    then raise exception 'Outside criteria. Use a documented exception.' using errcode='23514';end if;
   if p_action='measure' then
    select coalesce(max(m.slot),0)+1 into slot_no from ironclad69.measurements m where m.batch_id=stock.id;
    insert into ironclad69.measurements(id,batch_id,slot,quality,taper,shaft,notes,measured_at,actor)
     values(unit_id,stock.id,slot_no,'quarantine',coalesce(session_row.identity#>>'{specs,Taper}',''),
      coalesce(session_row.identity#>>'{specs,Shaft}',''),'ARTIFICER typed measurement',now(),member);
   end if;
   insert into artificer120.readings values(request_id,unit_id,session_id,member,entered,symbol,actual,decision,reason,now());
   insert into artificer120.current_reading values(unit_id,request_id) on conflict(unit) do update set reading=excluded.reading;
   update ironclad69.measurements set quality=case when decision in ('pass','exception') then 'accepted'
     when decision='rejected' then 'rejected' else 'quarantine' end where id=unit_id;
   if (select i.quantity from public.inventory i where i.component_id=stock.component_id)<dominion79.unavailable(stock.component_id) then
    raise exception 'Resolve existing stock holds before excluding more units' using errcode='23514';
   end if;
   result:=jsonb_build_object('unit',unit_id,'reading',request_id,'quality',decision,'entered',entered,'symbol',symbol,'deviation',
    round((actual-session_row.nominal)*100/session_row.nominal,6));
  end if;
 elsif p_action='set' then
  component:=p_data->>'component';
  perform dominion79.locks(jsonb_build_object(component,1));
  if jsonb_typeof(p_data->'units') is distinct from 'array' or coalesce(p_data->>'bp','') !~ '^[0-9]{1,4}$'
   then raise exception 'Select an eligible pair or quartet and matching tolerance' using errcode='22023';end if;
  select array_agg(distinct value::uuid order by value::uuid) into ids from jsonb_array_elements_text(p_data->'units');
  if cardinality(ids) not in (2,4) or cardinality(ids) is distinct from jsonb_array_length(p_data->'units') or array_position(ids,null) is not null then
   raise exception 'Select two or four distinct units' using errcode='22023';end if;
  criteria:=(p_data->>'bp')::numeric;
  if criteria>2000 then raise exception 'Matching tolerance must be within 0–20%%' using errcode='22023';end if;
  select count(*),count(distinct jsonb_build_array(s.kind,s.nominal,s.identity->'specs',s.identity->'manufacturer')),min(r.canonical),max(r.canonical),
   jsonb_agg(jsonb_build_object('unit',m.id,'reading',r.id,'measuredAt',r.measured_at,'entered',r.entered,'symbol',r.unit_symbol,
    'canonical',r.canonical::text,'nominal',s.nominal,'nominalUnit',s.identity->>'nominalUnit',
    'manufacturerTolerance',s.tolerance,'selectionCriteria',s.criteria,'qc',r.decision,
    'batch',b.id,'batchCostMinor',b.cost_minor,'batchQuantity',b.quantity) order by r.canonical,m.id)
  into recorded,needed,spread_min,spread_max,members
  from artificer120.current_reading h join artificer120.readings r on r.id=h.reading join artificer120.sessions s on s.id=r.session
  join ironclad69.measurements m on m.id=h.unit join ironclad69.batches b on b.id=m.batch_id
  where m.id=any(ids) and b.component_id=component and m.quality='accepted'
   and not exists(select from ironclad69.set_members sm where sm.unit_id=m.id and sm.active)
   and not exists(select from dominion79.active_units a where a.unit_id=m.id);
  if recorded<>cardinality(ids) or needed<>1 or (spread_max-spread_min)*10000>spread_min*criteria then
   raise exception 'These units are incompatible, unavailable or outside the matching tolerance' using errcode='23514';end if;
  if (select quantity from public.inventory where component_id=component)<dominion79.unavailable(component)+recorded then
   raise exception 'Existing stock holds leave too few free units' using errcode='23514';end if;
  insert into ironclad69.sets(id,component_id,tolerance_bp,state,actor) values(request_id,component,criteria,'allocated',member);
  insert into ironclad69.set_members(set_id,unit_id,active) select request_id,u,true from unnest(ids) u;
  insert into artificer120.set_evidence values(request_id,member,
   jsonb_build_object('members',members,'spread',(spread_max-spread_min)::text,'spreadPercent',round((spread_max-spread_min)*100/spread_min,9),
    'average',(select avg((m->>'canonical')::numeric) from jsonb_array_elements(members)m),'tolerancePercent',criteria/100));
  result:=jsonb_build_object('id',request_id);
 elsif p_action='release' then
  set_id:=(p_data->>'set')::uuid;
  select s.component_id into strict component from ironclad69.sets s join artificer120.set_evidence e on e.id=s.id where s.id=set_id;
  perform dominion79.locks(jsonb_build_object(component,1));
  if exists(select from ironclad69.set_members sm join dominion79.active_units a on a.unit_id=sm.unit_id
      where sm.set_id=set_id and sm.active)
   or not exists(select from ironclad69.sets s where s.id=set_id and s.state='allocated') then
   raise exception 'Only an unreserved prepared set can be released' using errcode='23514';end if;
  update ironclad69.sets set state='released',released_at=now() where id=set_id;
  update ironclad69.set_members sm set active=false where sm.set_id=set_id;
  result:=jsonb_build_object('released',true);
 else
  raise exception 'Unknown ARTIFICER action' using errcode='22023';
 end if;
 insert into artificer120.requests values(request_id,member,p_action,p_data,result);
 return result;
end
$$;
revoke all on function public.artificer120_admin(text,jsonb) from public,anon,authenticated;
grant execute on function public.artificer120_admin(text,jsonb) to authenticated;
