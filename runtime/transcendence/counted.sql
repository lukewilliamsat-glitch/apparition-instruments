-- Called only from the existing authenticated, idempotent purchase receipt writer.
-- The purchase header, physical inventory and line are already locked by that writer.
create or replace function ironclad69.counted_receipt(p_batch uuid,p_revision bigint,p_physical bigint,p_component text,p_qty int,p_actor uuid,p_receipt uuid,p_line uuid,p_cost bigint,p_lot text,p_proof text,p_date date)
returns void language plpgsql set search_path to '' as $$
declare b ironclad69.batches%rowtype; t bigint; n bigint; pool jsonb; ref text;
begin
 if p_proof is null or length(btrim(p_proof))<5 or p_date is null or p_qty<1 or p_cost<0 then
  raise exception 'Enter the original receipt date and evidence reference';
 end if;
 select quantity into strict n from public.inventory where component_id=p_component for update;
 select revision into strict t from ironclad69.tracking where component_id=p_component for update;
 if n is distinct from p_physical or t is distinct from p_revision then raise exception 'Stock changed; refresh the purchase' using errcode='PT409';end if;
 pool:=ironclad69.nexus_stock(p_component);
 if pool->>'reservationIntegrity' is distinct from 'consistent' or pool->>'balanceDelta' is distinct from '0'
 or (pool->>'available')::bigint is distinct from n then raise exception 'Resolve stock discrepancy or active holds first' using errcode='PT409';end if;
 select * into strict b from ironclad69.batches where id=p_batch and component_id=p_component for update;
 if b.origin not in ('opening','adjustment') or b.cost_minor is not null or b.receipt_id is not null
 or b.remaining<>b.quantity or b.remaining<p_qty
 or exists(select from ironclad69.measurements where batch_id=b.id)
 or exists(select from ironclad69.cost_snapshots where batch_id=b.id)
 or exists(select from ironclad69.constituent_snapshots where batch_id=b.id)
 or exists(select from ironclad69.opening_evidence where batch_id=b.id)
 or exists(select from artificer120.sessions where batch=b.id)
 then raise exception 'Choose untouched, uncosted opening or stocktake units with no existing allocation evidence' using errcode='PT409';end if;
 ref:='Already counted; original pool batch '||b.id||' ('||b.origin||', '||b.quantity||' units). '||p_proof;
 -- Split the original batch rather than pretending the transferred units were consumed.
 if b.quantity=p_qty then delete from ironclad69.batches where id=b.id;
 else update ironclad69.batches set quantity=quantity-p_qty,remaining=remaining-p_qty where id=b.id;end if;
 insert into ironclad69.batches(component_id,origin,receipt_id,line_id,lot,notes,quantity,remaining,cost_minor,evidence,cost_evidence_date)
 values(p_component,'receipt',p_receipt,p_line,p_lot,ref,p_qty,p_qty,p_cost,p_proof,p_date);
 update ironclad69.tracking set revision=revision+1 where component_id=p_component;
 insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
 values(p_component,'receipt',n,0,n,ref,p_actor,p_receipt);
 if (select quantity from public.inventory where component_id=p_component) is distinct from n or
 (select sum(remaining) from ironclad69.batches where component_id=p_component) is distinct from n::numeric
 then raise exception 'Counted receipt did not preserve the physical stock';end if;
end $$;
revoke all on function ironclad69.counted_receipt(uuid,bigint,bigint,text,int,uuid,uuid,uuid,bigint,text,text,date) from public,anon,authenticated;
