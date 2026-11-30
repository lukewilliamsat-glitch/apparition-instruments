-- Isolated fixtures only.
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$begin
 if (select count(*) from specimen115b.specimen where id in ('SV-018A','SV-018B','SV-019'))<>3 then raise exception 'Missing CTS register';end if;
 if exists(select from specimen115b.specimen where id in ('SV-018A','SV-018B','SV-019') and (not representative or permissions<>'unverified_private_only' or public_url is not null)) then raise exception 'Unsafe new CAD exposure';end if;
 begin insert into specimen115b.specimen(id,name,category) values('SV-018C','Invalid suffix','other');raise exception 'Invalid suffix accepted';exception when check_violation then null;end;
 if jsonb_array_length(public.specimen115b_public()->'assignments')<>0 then raise exception 'Private model leaked';end if;
 if (select metadata#>>'{evolution115c,status}' from public.kit_definition_internal where assembly_id='kit-les-paul')<>'disabled_draft' then raise exception 'Commercial draft not closed';end if;
end $$;
select 'PASS CTS suffix constraints, private-only register, narrow projection and centrally saved disabled draft pricing';
