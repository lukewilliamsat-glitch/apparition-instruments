-- ASSURANCE production catalog preflight only; no installation or business data writes.
-- Pinned source fa79571c7cb36a63032dea1aa479a03713431894; independently verify target project acdxpxvksvdwfajntzfx outside SQL.
-- Exact definition hashes from six accepted baseline registers; overload ambiguity fails closed.
-- A matching result is not schema, ACL, dependency, hosted acceptance or release certification.
with expected(grp,name,hash) as (values
  ('commerce-bridge','public.acknowledge_partial_refund','342135e4624e3c99b64e02c14c00b249'),
  ('commerce-bridge','public.advance_order_fulfilment','0574b447132595ad9d7785b49498fbd3'),
  ('commerce-bridge','public.correct_order_fulfilment','b71686762bd6f0a68b29259d01853ec5'),
  ('commerce-bridge','public.fulfil_paid_stripe_checkout','bb9667b96e2aa3d8a557863434463294'),
  ('commerce-bridge','public.nocturne91_advance_order','c909ad0142a669570256e21b94ddb72e'),
  ('commerce-bridge','public.record_verified_stripe_refund','641531809393e7e596b89a5a6404fcc3'),
  ('commerce-pricing','coronation122b.apply_offer','6f0a346cf31dcd8768c29e30e4d5f172'),
  ('commerce-pricing','coronation122b.claim_code','9e387d26a32857d88a9d375f647a8c3c'),
  ('commerce-pricing','coronation122b.fingerprint','3246f9a9062652668dd3d6a1626e9536'),
  ('commerce-pricing','coronation122b.price','4c70e707f6dc412ac3c3aa60018246ae'),
  ('commerce-pricing','coronation122b.require_int','a0c1d1b528f5ac0375952da33500ae63'),
  ('commerce-pricing','public.coronation122b_checkout','0127df5cb3e2655a25153e95ecf34bc7'),
  ('finality-import','ironclad69.average_order_lines','62947388571d52bb74e3b958f4d633f0'),
  ('finality-import','ironclad69.freeze_order_average','e85bdbb671b471008df84ba1d4705003'),
  ('finality-import','ironclad69.capture_pool_before_change','4eb6f70b8f09bc2033b110323f06573e'),
  ('finality-import','public.apply_order_inventory','9d1c421b855ded51ce681ec46cf32a13'),
  ('finality-import','public.marketplace116b_commit_commercial','812fd98927fd680353de909738ac96ac'),
  ('finality-returns','public.ironclad69_write','4e23a2534d34074f42d28fd8f34d731d'),
  ('finality-returns','ironclad69.actor','dfd0d21e2b3f4f16701b8deb7f5953c4'),
  ('finality-returns','ironclad69.integer','60701847ffe9a3146f802946e61b2272'),
  ('finality-returns','ironclad69.clean','636fbd682eb182db2524d138c3b2751d'),
  ('finality-returns','ironclad69.enrol','06d42b4f1c959c05f0889aa2e6f9de0e'),
  ('finality-returns','ironclad69.change_qty','1f2c3fb8eba8cb9192830e19a61d0085'),
  ('unification-operations','public.record_order_dispatch_details','da7b7c38e3b1ae378702ad9659cf0495'),
  ('unification-operations','public.claim_external_dispatch','80561914bde324779ae535bc967cfe58'),
  ('unification-operations','public.external_dispatch_recipient_allowed','ffc74b4b883cbe39cda1365222eb0ee2'),
  ('unification-operations','public.request_dispatch_resend','2cfc70585c4a6bef890cb1776a81b3f8'),
  ('unification-operations','public.request_external_dispatch','f5b731f284712fd5e48d8455b518f7f4'),
  ('unification-operations','public.dispatch_preview_state','cbda7090c19ef9ba6bc3f55e1f83bb01'),
  ('unification-operations','public.get_dispatch_preview_context','d5c6b7dece235a0b9908706197d6e0c2'),
  ('unification-operations','public.confirm_dispatch_preview','cfd23c87fe4238aa4b3637196d14c945'),
  ('unification-operations','marketplace116a.create_commercial_order','71c23d521a37bd4f4ca4dcf8ac3f5fb7'),
  ('unification','ironclad69.commerce_enabled','4a316353a78b28ff9cc26b95e16655dc'),
  ('unification','ironclad69.track_inventory','39c2b97c7dccb8fb92eda07588786d1b'),
  ('unification','ironclad69.reservations','14fac1a5f818ce8e55a0df07250fbb61'),
  ('unification','dominion79.requirements','f4eda4acb220f233cf4a5d7ff1404a67'),
  ('unification','dominion79.unavailable','e12f0c37708904e372c2b61e9f7c528a'),
  ('unification','dominion79.guard_inventory','787e3bcce27eae7f827b08f5be7a103e'),
  ('unification','dominion79.reserve','1421346811fee6c017a5f9c04d0312ef'),
  ('unification','public.convergence92_prepare','d613c0d0556d888f539e4e300fc4fcd8'),
  ('unification','public.convergence92_attach','aec681668e724c358f96ccba40e0379f')
), actual as (
 select n.nspname||'.'||p.proname name,md5(pg_get_functiondef(p.oid)) hash
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where p.prokind='f' and n.nspname in ('public','ironclad69','dominion79','coronation122b','marketplace116a')
), checks as (
 select e.grp,e.name,e.hash,count(a.hash) overloads,count(a.hash) filter(where a.hash=e.hash) matches
 from expected e left join actual a on a.name=e.name group by e.grp,e.name,e.hash
)
select grp,count(*) expected_count,count(*) filter(where overloads=1 and matches=1) matched_count,
 bool_and(overloads=1 and matches=1) definition_gate,
 coalesce(jsonb_agg(jsonb_build_object('name',name,'overloads',overloads,'matches',matches)) filter(where overloads<>1 or matches<>1),'[]'::jsonb) mismatches
from checks group by grp order by grp;
