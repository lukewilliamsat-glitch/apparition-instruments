-- Drops only V's entry points. Historical evidence stays in Foundry.
begin;
drop function public.ironclad69_history(jsonb,uuid),public.ironclad69_checks();
drop function ironclad_v.history(jsonb,uuid),ironclad_v.checks();
drop schema ironclad_v restrict;
notify pgrst,'reload schema';
commit;
