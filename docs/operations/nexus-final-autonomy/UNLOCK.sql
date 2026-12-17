-- Read only. Physical counts are dated observations, never receipt instructions.
-- Run with existing operator access. No buyer identifiers or vault material.
with counts(component_id, counted) as (
  values ('bleed-duncan',171), ('bleed-cap',200), ('bleed-prs',38)
), pool as (
  select component_id, sum(remaining) units,
    sum(case when cost_minor is null then remaining else 0 end) uncosted
  from ironclad69.batches group by component_id
), purchases as (
  select component_id, sum(quantity) ordered, sum(received) received,
    sum(quantity-received) line_balance
  from ironclad69.purchase_lines group by component_id
)
select counts.*, units, uncosted, counted-units as difference_at_review,
  ordered, received, line_balance,
  (select count(*) from marketplace116a.privacy_events
   where outcome='pending_review') as pending_privacy
from counts left join pool using(component_id)
left join purchases using(component_id) order by component_id;
