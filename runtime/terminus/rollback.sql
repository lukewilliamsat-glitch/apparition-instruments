-- Owner-reviewed recovery: remove only automatic entry points.
-- Existing opening and subsequent movement records remain the authoritative ledger.
begin;
set local lock_timeout='3s';
drop trigger if exists ironclad69_terminus_before on public.inventory;
drop trigger if exists ironclad69_track_terminus_after on public.inventory;
drop trigger if exists ironclad69_terminus_active on public.components;
drop function if exists ironclad69.terminus_before_stock();
drop function if exists ironclad69.terminus_after_stock();
drop function if exists ironclad69.terminus_active_component();
commit;
