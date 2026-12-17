-- ALREADY APPLIED; retained as audit evidence, DO NOT replay.
do $$
declare r record; s jsonb; ref uuid := '17122026-1710-4000-8000-000000000038';
begin
 if exists(select from ironclad69.movements where source=ref) then
  raise exception 'Stock count already recorded; inspect receipts';
 end if;
 if exists(select from marketplace116.automation where operation in ('Order import','Listing stock') and enabled) then
  raise exception 'Concurrent marketplace writer enabled';
 end if;
 perform 1 from public.inventory where component_id in ('bleed-cap','bleed-duncan','bleed-prs') order by component_id for update;
 for r in select * from (values ('bleed-cap',1,200,1),('bleed-duncan',172,171,2),('bleed-prs',50,38,1)) as v(c,old_qty,new_qty,rev) order by c loop
  s:=ironclad69.nexus_stock(r.c);
  if s->>'onHand'<>r.old_qty::text or s->>'balanceDelta'<>'0' or s->>'reservationIntegrity'<>'consistent'
    or s->>'reserved'<>'0' or s->>'protected'<>'0'
    or not exists(select 1 from ironclad69.tracking t where t.component_id=r.c and t.revision=r.rev)
    or exists(select from ironclad69.measurements m join ironclad69.batches b on b.id=m.batch_id where b.component_id=r.c and m.quality<>'retired') then
    raise exception 'Stock basis changed for %',r.c;
  end if;
  perform ironclad69.change_qty(r.c,r.old_qty,r.new_qty,'stocktake',
    'Owner confirmed physical count 2026-12-17; NEXUS reconciliation; system operator; no historical receipt inferred',
    null,ref,null,null,'','Owner confirmed physical count; unmatched acquisition cost unknown');
  s:=ironclad69.nexus_stock(r.c);
  if s->>'onHand'<>r.new_qty::text or s->>'balanceDelta'<>'0' or s->>'reservationIntegrity'<>'consistent'
    or not exists(select from ironclad69.movements m where m.component_id=r.c and m.source=ref and m.previous=r.old_qty and m.resulting=r.new_qty) then
    raise exception 'Stock receipt verification failed for %',r.c;
  end if;
 end loop;
end $$;