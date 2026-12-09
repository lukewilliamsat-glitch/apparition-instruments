-- Runs inside the future exact-order transaction after provider identity has
-- been verified. No public or service-role grants. Holding the stock row is the
-- same lock used by checkout, set preparation and inventory corrections.
create function marketplace116a.exact_pair_plan(p_component text,p_pairs integer,p_loose integer)
returns jsonb language plpgsql set search_path='' as $$
declare actual bigint; extra bigint; selected uuid[]; picked integer; members jsonb;
begin
 if p_component is null or p_pairs is null or p_pairs not between 1 and 99
  or p_loose is null or p_loose not between 0 and 999 then
  raise exception 'Invalid matched order quantities' using errcode='22023'; end if;
 select i.quantity into actual from public.inventory i
  where i.component_id=p_component and i.stock_unit='item' for update;
 if not found then raise exception 'The shared inventory pool is unavailable' using errcode='23514'; end if;
 extra:=actual-dominion79.unavailable(p_component,null);
 if extra<p_loose then
  raise exception 'Loose stock is reserved, quality held, or allocated to matched sets' using errcode='23514';
 end if;

 select array_agg(ready.id order by ready.created_at,ready.id) into selected from (
  select s.id,s.created_at
  from ironclad69.sets s join artificer120.set_evidence e on e.id=s.id
  cross join lateral (
   select count(*) as members,
    bool_and(m.quality='accepted' and b.component_id=p_component and b.remaining>0
      and r.decision='pass' and session.kind='capacitance'
      and exists(select from jsonb_array_elements(e.basis->'members') ev
        where ev->>'unit'=m.id::text and ev->>'reading'=r.id::text and ev->>'batch'=b.id::text)
      and not exists(select from dominion79.active_units a where a.unit_id=m.id)) as valid
   from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id
    join ironclad69.batches b on b.id=m.batch_id
    left join artificer120.current_reading current on current.unit=m.id
    left join artificer120.readings r on r.id=current.reading
    left join artificer120.sessions session on session.id=r.session
   where sm.set_id=s.id and sm.active
  ) units
  where s.component_id=p_component and s.state='allocated'
   and units.members=2 and units.valid is true and jsonb_array_length(e.basis->'members')=2
  order by s.created_at,s.id limit p_pairs
 ) ready;
 if coalesce(cardinality(selected),0)<>p_pairs then
  raise exception 'Insufficient eligible measured capacitor pairs' using errcode='23514'; end if;

 perform 1 from ironclad69.sets s where s.id=any(selected) order by s.id for update;
 perform 1 from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id
  where sm.set_id=any(selected) and sm.active order by m.id for update of m,sm;
 select count(*)::int,jsonb_agg(jsonb_build_object('set',sm.set_id,'unit',m.id,'reading',r.id,
  'canonical',r.canonical::text,'batch',b.id,'batchCostMinor',b.cost_minor,'batchQuantity',b.quantity)
  order by sm.set_id,m.id)
 into picked,members
 from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id
 join ironclad69.batches b on b.id=m.batch_id
 join artificer120.current_reading cur on cur.unit=m.id join artificer120.readings r on r.id=cur.reading
 where sm.set_id=any(selected) and sm.active and m.quality='accepted' and r.decision='pass'
  and not exists(select from dominion79.active_units a where a.unit_id=m.id);
 if picked<>p_pairs*2 or exists(
  select from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id
    join ironclad69.batches b on b.id=m.batch_id where sm.set_id=any(selected) and sm.active
    group by b.id,b.remaining having count(*)>b.remaining
 ) then raise exception 'Measured allocation changed or its batch would be oversold' using errcode='23514'; end if;
 return jsonb_build_object('component',p_component,'pairs',p_pairs,'loose',p_loose,'sets',selected,'units',members);
end $$;
revoke all on function marketplace116a.exact_pair_plan(text,integer,integer) from public,anon,authenticated,service_role;
