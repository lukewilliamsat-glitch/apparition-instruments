do $test$
begin
  if (select count(*) from public.components where category='resistors' and not individually
      and (id,specs->>'Resistance') in (('RES-VISH-CMF55-1K1-1P','1100 Ω'),('RES-VISH-CMF55-2K2-1P','2200 Ω')))<>2
  then raise exception 'Resistor records were not moved correctly'; end if;
  if (select count(*) from specimen115b.specimen where id in ('SV-003','SV-004','SV-005','SV-006') and representative and public_url like '/assets/bleed115d/%')<>4
  then raise exception 'Missing representative models'; end if;
  if public.specimen115b_public()::text like '%SV-004%' then raise exception 'Unexpected commercial binding'; end if;
end
$test$;
