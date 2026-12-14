-- Isolated supplemental stock read contract, not a new reservation authority.
-- Reuse the sealed Forge function and the existing DOMINION guard.
do $guard$
declare src text:=pg_get_functiondef('ironclad69.nexus_stock(text)'::regprocedure);
 before_block text:=$before$ select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,$before$;
 after_block text:=$after$ , integrity as (
 select
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held' and (l.picked_units is null or l.quantity<0 or cardinality(l.picked_units)>l.quantity)) malformed,
  (select count(*) from (
   select u from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u where l.component_id=p_component and h.state='held'
   group by u having count(*)>1
  ) duplicates) duplicates,
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u
   where l.component_id=p_component and h.state='held' and not exists(
    select 1 from dominion79.active_units a join ironclad69.measurements m on m.id=a.unit_id
    join ironclad69.batches b on b.id=m.batch_id
    join ironclad69.set_members sm on sm.unit_id=m.id and sm.active
    join ironclad69.sets st on st.id=sm.set_id and st.state='allocated'
    where a.unit_id=u and a.order_id=l.order_id and b.component_id=p_component
      and st.component_id=p_component and m.quality='accepted'
   )) invalid_picks,
  (select coalesce(sum(cardinality(l.picked_units)),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held') picked
 )
 select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,$after$;
begin
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Forge integrity anchor mismatch';end if;
 src:=replace(src,before_block,after_block);
 before_block:=$before$'available',case when physical>=blocked and held<=blocked then physical-blocked end,
  'balanceDelta',physical-units) from stock cross join pool$before$;
 after_block:=$after$'available',case when physical>=blocked and held<=blocked and malformed=0 and duplicates=0 and invalid_picks=0 then physical-blocked end,
  'balanceDelta',physical-units,'exactPicked',picked,
  'reservationIntegrity',case when malformed>0 or duplicates>0 or invalid_picks>0 or held>blocked or physical<blocked then 'review' else 'consistent' end,
  'reservationIssues',jsonb_build_object('malformedLines',malformed,'duplicateUnits',duplicates,'invalidPicks',invalid_picks))
  from stock cross join pool cross join integrity$after$;
 if array_length(string_to_array(src,before_block),1)<>2 then raise exception 'Forge availability anchor mismatch';end if;
 execute replace(src,before_block,after_block);
end $guard$;
