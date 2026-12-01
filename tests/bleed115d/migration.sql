begin;
set local lock_timeout='3s';
-- Take the two exact records only, preserving existing commercial data and identifiers.
do $migration$
declare updated integer;
begin
  with target(id,reference,ohms) as (values
    ('RES-VISH-CMF55-1K1-1P','CMF551K1000FHEB','1100 Ω'),
    ('RES-VISH-CMF55-2K2-1P','CMF552K2000FHEB','2200 Ω'))
  update public.components c
  set category='resistors',specs=c.specs||jsonb_build_object(
    'Resistance',t.ohms,'Tolerance','1%','Construction','Metal film')
  from target t where c.id=t.id and c.category='other'
      and c.specs->>'Reference'=t.reference and not c.individually;
  get diagnostics updated=row_count;
  if updated<>2 then raise exception 'Expected both original non-retail resistor records'; end if;
end
$migration$;
alter table specimen115b.specimen drop constraint specimen_category_check;
alter table specimen115b.specimen add constraint specimen_category_check
  check(category in ('potentiometers','capacitors','resistors','treble-bleeds','pickups','switches','jacks','instruments','other'));
-- These four records use our original procedural geometry; no private CAD is promoted.
insert into specimen115b.specimen(id,name,category,manufacturer,description,representative,state,permissions,public_url,metadata)
select id,name,category,manufacturer,'Representative geometry for treble bleed inspection',true,'approved','public_reuse_confirmed',
  '/assets/bleed115d/'||lower(id)||'.glb', jsonb_build_object('source','115D original procedural geometry','limitations',jsonb_build_array('Representative package geometry. Check the physical part before soldering.'))
from (values
  ('SV-003','Premium 225P treble bleed capacitor','capacitors','CDE'),
  ('SV-004','CMF55 axial resistor','resistors','Vishay Dale'),
  ('SV-005','Standard film treble bleed capacitor','capacitors',''),
  ('SV-006','Parallel treble bleed assembly','treble-bleeds','Apparition')
) as model(id,name,category,manufacturer);
insert into specimen115b.association(component_id,specimen_id,exact,note)
select c.id,'SV-004',false,'Representative CMF55 package. Resistance is defined by the component record.'
from public.components c where c.id in ('RES-VISH-CMF55-1K1-1P','RES-VISH-CMF55-2K2-1P')
on conflict(component_id) do nothing;
commit;
