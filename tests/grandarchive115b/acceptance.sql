-- Isolated fixture records only; never run this file against production.
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select public.specimen115b_write('specimen','{"id":"SV-018","name":"Fixture private specimen","category":"potentiometers","revision":0,"state":"draft"}', '10000000-0000-4000-8000-000000000001');
select public.specimen115b_write('associate','{"items":[{"component_id":"fixture-alpha","specimen_id":"SV-018","revision":0,"exact":false}]}','10000000-0000-4000-8000-000000000002');
select public.specimen115b_write('associate','{"items":[{"component_id":"fixture-alpha","specimen_id":"SV-018","revision":0,"exact":false}]}','10000000-0000-4000-8000-000000000002');
do $$begin
 if (select count(*) from specimen115b.audit where action='associate')<>1 then raise exception 'Duplicate audit';end if;
 begin perform public.specimen115b_write('associate','{"items":[{"component_id":"fixture-alpha","specimen_id":"SV-018","revision":0}]}',gen_random_uuid());raise exception 'Stale accepted';exception when serialization_failure then null;end;
 begin perform public.specimen115b_write('associate','{"items":[{"component_id":"fixture-alpha","specimen_id":"SV-018","revision":1},{"component_id":"fixture-cap","specimen_id":"SV-018","revision":0}]}',gen_random_uuid());raise exception 'Incompatible accepted';exception when raise_exception then if sqlerrm='Incompatible accepted' then raise;end if;end;
 if (select revision from specimen115b.association where component_id='fixture-alpha')<>1 then raise exception 'Partial bulk commit';end if;
 if jsonb_array_length(public.specimen115b_public()->'assignments')<>0 then raise exception 'Private metadata leaked';end if;
 begin perform public.specimen115b_write('specimen','{"id":"SV-018","name":"Unsafe public release","category":"potentiometers","revision":2,"permissions":"public_reuse_confirmed"}',gen_random_uuid());raise exception 'Clearance bypass';exception when raise_exception then if sqlerrm='Clearance bypass' then raise;end if;end;
 begin perform public.specimen115b_write('specimen','{"id":"SV-014","name":"Reserved","category":"other","revision":0}',gen_random_uuid());raise exception 'Reservation reused';exception when raise_exception then if sqlerrm='Reservation reused' then raise;end if;end;
end $$;
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$begin begin perform public.specimen115b_read();raise exception 'Non-admin read';exception when insufficient_privilege then null;end;end $$;
set request.jwt.claim.sub='';
set role anon;
do $$begin
 begin perform public.specimen115b_read();raise exception 'Anonymous read';exception when insufficient_privilege then null;end;
 begin perform public.specimen115b_ticket('hash');raise exception 'Anonymous ticket';exception when insufficient_privilege then null;end;
end $$;
select public.specimen115b_public();
reset role;
do $$begin
 if exists(select from storage.buckets where id='specimen-vault-private' and public) then raise exception 'Public private bucket';end if;
 if exists(select from information_schema.role_table_grants where table_schema='specimen115b' and grantee in ('anon','authenticated','service_role')) then raise exception 'Direct private grant';end if;
 if exists(select from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='specimen115b' and c.relkind='r' and not c.relrowsecurity) then raise exception 'RLS disabled';end if;
end $$;
select 'PASS exact scoped access, RLS/grants, idempotency, conflict and category rejection, atomic bulk rollback, private-only public projection, clearance and reserved ID safeguards' receipt;
