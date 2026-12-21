-- Halt builds without reverting real receipts or erasing history.
begin;
set local lock_timeout='3s';
drop function public.ironclad_foundry(text,jsonb,uuid);
do $undo$
begin
 if not exists(select from ironclad69.foundry_runs) and not exists(select from ironclad69.foundry_recipes) then
 execute $restore$CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- The single landed acquisition pool. No separate material valuation.
  with units as (
    select b.remaining,b.quantity,
      case when b.cost_minor>=0 and b.quantity>0 and b.remaining between 1 and b.quantity
        and (
          (b.origin='receipt' and r.id is not null and po.state in ('partial','received')
           and l.component_id=b.component_id and l.received between b.quantity and l.quantity
           and e.batch_id is null)
          or (b.origin='opening' and e.total_minor=b.cost_minor and e.effective_date=b.cost_evidence_date
           and length(btrim(e.evidence))>=8 and e.evidence=b.evidence
           and e.evidence !~* 'material[ -]only|raw[ -]materials?')
        ) then b.cost_minor end landed_minor
    from ironclad69.batches b
    left join ironclad69.receipts r on r.id=b.receipt_id
    left join ironclad69.purchase_orders po on po.id=r.po_id
    left join ironclad69.purchase_lines l on l.id=b.line_id and l.po_id=po.id
    left join ironclad69.opening_evidence e on e.batch_id=b.id
    where b.component_id=p_component and b.remaining>0
  )
  select jsonb_build_object('units',coalesce(sum(remaining),0),
    'costedUnits',coalesce(sum(remaining) filter(where landed_minor is not null),0),
    'knownValueMinor',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))),
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$
$restore$;
 drop trigger guard_foundry_source on ironclad69.batches;
 drop function ironclad69.guard_foundry_source();
 drop table ironclad69.foundry_runs,ironclad69.foundry_recipes;
 else
 raise notice 'History retained including acquisition costs. Restore only the reviewed RPC to resume.';
 end if;
end $undo$;
commit;
