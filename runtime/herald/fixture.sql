-- Throwaway CI database only.
do $$begin
 if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
end$$;
create function public.command63_finance_actor() returns uuid language plpgsql as $$
begin
 if current_setting('fixture.member',true) is distinct from 'yes' then raise insufficient_privilege; end if;
 return '00000000-0000-4000-8000-000000000001'::uuid;
end $$;
