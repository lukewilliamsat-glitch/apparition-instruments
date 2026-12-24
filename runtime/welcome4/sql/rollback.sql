-- Remove only the additive visibility check. Leave all campaign records intact.
BEGIN;
DROP FUNCTION IF EXISTS public.welcome_offer_available() RESTRICT;
NOTIFY pgrst, 'reload schema';
COMMIT;
