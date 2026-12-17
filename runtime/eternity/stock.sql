CREATE OR REPLACE FUNCTION ironclad69.nexus_stock(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with pool as (
  select (p->>'units')::bigint units,(p->>'costedUnits')::bigint covered,(p->>'unitMicro')::numeric rate,(p->>'knownValueMinor')::numeric known_value
  from (select ironclad69.weighted_pool(p_component) p) q
 ), stock as (
  select (select quantity from public.inventory where component_id=p_component) physical,
   dominion79.unavailable(p_component) blocked,
   (select coalesce(sum(l.quantity),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
    where l.component_id=p_component and h.state='held') held,
   (select coalesce(sum(p.quantity),0) from dominion79.provenance p join dominion79.holds h using(order_id)
    where p.component_id=p_component and h.state='consumed') consumed
 )
 , integrity as (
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
 select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,
  'unitMicro',case when units=physical then rate end,
  'knownValueMinor',case when units=physical then known_value end,
  'coverage',case when physical is null then 'missing' when units<>physical then 'unreconciled'
   when covered=0 then 'unknown' when covered<units then 'partial' else 'full' end,
  'basis',case when units=physical and covered>0 then 'estimated_landed' else 'unknown' end,
  'onHand',physical,'reserved',held,'protected',blocked-held,'consumedDominion',consumed,
  'available',case when physical>=blocked and held<=blocked and malformed=0 and duplicates=0 and invalid_picks=0 then physical-blocked end,
  'balanceDelta',physical-units,'exactPicked',picked,
  'reservationIntegrity',case when malformed>0 or duplicates>0 or invalid_picks>0 or held>blocked or physical<blocked then 'review' else 'consistent' end,
  'reservationIssues',jsonb_build_object('malformedLines',malformed,'duplicateUnits',duplicates,'invalidPicks',invalid_picks))
  from stock cross join pool cross join integrity
$function$

;
