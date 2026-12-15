-- Read-only synthetic predicate truth table. Not full routine acceptance.
with fixtures(label,outcome,matched,expect_pending,expect_fee_hold) as (
 values ('legacy-null',null::text,false,true,true),
 ('pending-unmatched','pending_review',false,true,true),
 ('pending-matched','pending_review',true,true,true),
 ('resolved-no-match','no-local-data',false,false,false),
 ('resolved-matched','legal-retention',true,false,true),
 ('provider-test','provider-test',false,false,false),
 ('erased-matched','erased',true,false,true),
 ('legacy-matched',null::text,true,true,true)
), observed as (
 select *, (outcome is null or outcome='pending_review') as actual_pending,
 ((outcome is null or outcome='pending_review') or matched) as actual_fee_hold
 from fixtures
)
select label,actual_pending,actual_fee_hold,
 (actual_pending is not distinct from expect_pending and actual_fee_hold is not distinct from expect_fee_hold) as passed
from observed order by label;