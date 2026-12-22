-- Rehearse actual scheduler planning/targeted revalidation in a disposable database.
-- The prior VANGUARD tests run separately. Here each UPDATE is a fixture-only
-- stand-in for the existing command63_financial_save revision path.
do $$declare item record; exact_item record; n integer; ref text;
begin
 for i in 1..3 loop
  select count(*) into n from marketplace116a.vanguard_evidence_plan(now());
  if n<>1 then raise exception 'Expected one special plan, got %',n;end if;
  select * into strict item from marketplace116a.autonomy_finance_document_plan(now());
  select * into strict exact_item from marketplace116a.autonomy_finance_document_plan(now(),item.order_id);
  if (item.revision,item.basis,item.document) is distinct from (exact_item.revision,exact_item.basis,exact_item.document) then raise exception 'Targeted revalidation changed';end if;
  select reference into ref from public.orders where id=item.order_id;
  if ref not in ('FIXTURE-1','FIXTURE-2','FIXTURE-4') then raise exception 'Ordinary work leaked into special batch';end if;
  update public.order_financial_records f set document=item.document,revision=f.revision+1 where f.order_id=item.order_id;
 end loop;
 if exists(select from marketplace116a.vanguard_evidence_plan(now())) then raise exception 'Special backlog did not converge';end if;
 if (select document#>>'{fees,1,actualMinor}' from order_financial_records f join orders o on o.id=f.order_id where o.reference='FIXTURE-1')<>'0' then raise exception 'Historical zero not saved';end if;
 if (select document#>>'{fees,1,actualMinor}' from order_financial_records f join orders o on o.id=f.order_id where o.reference='FIXTURE-2')<>'0' then raise exception 'Provider zero not saved';end if;
 if (select document#>>'{costs,packaging,minor}' from order_financial_records f join orders o on o.id=f.order_id where o.reference='FIXTURE-4')<>'10' then raise exception 'Packaging correction not saved';end if;
 if (select document#>>'{costs,shipping,minor}' from order_financial_records f join orders o on o.id=f.order_id where o.reference='FIXTURE-4')<>'91' then raise exception 'Postage changed';end if;
 -- A normal positive advertising debit can still be planned when special work is clear.
 select * into strict item from marketplace116a.autonomy_finance_document_plan(now());
 select reference into ref from public.orders where id=item.order_id;
 if ref<>'FIXTURE-3' or item.document#>>'{fees,1,actualMinor}'<>'24' then raise exception 'Ordinary debit lost';end if;
 update public.order_financial_records f set document=item.document,revision=f.revision+1 where f.order_id=item.order_id;
 if exists(select from marketplace116a.autonomy_finance_document_plan(now())) then raise exception 'Repeated plan';end if;
end $$;
-- Late signed evidence remains eligible even after organic backlog drained.
insert into marketplace116.financial_evidence select 'production','fixture','FEE-late',jsonb_build_object('ref',external_reference,'id','FEE-late','type','Ad fee','feeType','AD_FEE','kind','NON_SALE_CHARGE','direction','DEBIT','amount',24,'status','PAYOUT'),now(),'verified',now() from orders where reference='FIXTURE-2';
do $$declare item record; oid uuid;begin
 select id into oid from orders where reference='FIXTURE-2';
 select * into strict item from marketplace116a.autonomy_finance_document_plan(now());
 if item.order_id<>oid or item.document#>>'{fees,1,actualMinor}'<>'24' then raise exception 'Late debit lost after convergence';end if;
end $$;
