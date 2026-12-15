-- Exact deployed pool functions and accepted freeze triggers must be installed first.
do $test$ declare v jsonb; item jsonb; kit jsonb; begin
 v:=ironclad69.weighted_pool('cap');
 if v is distinct from '{"units":10,"costedUnits":10,"unitMicro":300000}'::jsonb then raise exception 'Receipt/opening weighted calculation: %',v;end if;
 v:=ironclad69.nexus_stock('partial');
 if v->>'coverage' is distinct from 'partial' or (v->>'unitMicro')::bigint is distinct from 200000 then raise exception 'Partial coverage';end if;
 if ironclad69.nexus_stock('unreconciled')->>'unitMicro' is not null or ironclad69.nexus_stock('unreconciled')->>'coverage'<>'unreconciled' then raise exception 'Unbalanced pool estimate';end if;
 if ironclad69.weighted_pool('material')->>'unitMicro' is not null or ironclad69.weighted_pool('orphan')->>'unitMicro' is not null then raise exception 'Unsupported evidence accepted';end if;
 if (ironclad69.weighted_pool('zero')->>'unitMicro')::bigint is distinct from 0 then raise exception 'Known zero not retained';end if;
 item:='{"type":"component","productId":"cap","sku":"CAP","currency":"GBP","quantity":2,"snapshot":{"sku":"CAP","componentId":"cap"}}';
 kit:='{"type":"kit","productId":"kit","sku":"KIT","currency":"GBP","quantity":1,"snapshot":{"stockRequirements":[{"componentId":"cap","quantity":2},{"componentId":"pot","quantity":1}]}}';
 v:=ironclad69.average_order_lines(jsonb_build_array(item,kit),null,true);
 if (v#>>'{0,unit_micro}')::bigint is distinct from 300000 or (v#>>'{1,unit_micro}')::bigint is distinct from 1100000 then raise exception 'Component/kit estimate: %',v;end if;
 if ironclad69.average_order_lines(jsonb_build_array(jsonb_set(item,'{sku}','"WRONG"')),null,true)<>'[]' or ironclad69.average_order_lines(jsonb_build_array(item||'{"exactUnitIds":["fixture"]}'),null,true)<>'[]' then raise exception 'Identity or exact pick improperly estimated';end if;
 item:=item||'{"productId":"partial","sku":"PARTIAL","snapshot":{"sku":"PARTIAL","componentId":"partial"}}';
 v:=ironclad69.average_order_lines(jsonb_build_array(item),null,true);
 if v#>>'{0,coverage}' is distinct from 'partial' then raise exception 'Estimate coverage missing';end if;
end $test$;
create trigger fixture_pool_capture before update on public.inventory for each row execute function ironclad69.capture_pool_before_change();
create constraint trigger fixture_freeze after insert or update on public.orders deferrable initially deferred for each row execute function ironclad69.freeze_order_average();
begin;
update public.inventory set quantity=quantity-2 where component_id='cap';
update ironclad69.batches set remaining=remaining-2 where id='40000000-0000-0000-0000-000000000001';
insert into public.orders values('50000000-0000-0000-0000-000000000001','[{"type":"component","productId":"cap","sku":"CAP","currency":"GBP","quantity":2,"snapshot":{"sku":"CAP","componentId":"cap"}}]','GBP','paid',now());
set constraints all immediate;
do $freeze$ begin
 if (select (costs#>>'{0,unit_micro}')::bigint from ironclad69.order_average_cost where order_id='50000000-0000-0000-0000-000000000001') is distinct from 300000 then raise exception 'Sale-time pool not frozen';end if;
 if (ironclad69.weighted_pool('cap')->>'unitMicro')::bigint is distinct from 325000 then raise exception 'Post-consumption pool not recalculated';end if;
end $freeze$;
rollback;
do $rollback$ begin
 if (select quantity from public.inventory where component_id='cap')<>10 or exists(select from public.orders) or exists(select from ironclad69.order_average_cost) then raise exception 'Fixture rollback';end if;
end $rollback$;
select 'Canonical pool: receipt/opening weighting, partial/unknown/zero, identity, kit BOM, frozen pre-sale costs and rollback passed' as result;
