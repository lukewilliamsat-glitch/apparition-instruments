-- Extend only the disposable HORIZON CI database. No provider connections.
do $$begin if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;end$$;
create table marketplace116a.issues(
 env text not null,subject text not null,issue_key text not null,ref text,kind text not null,detail text not null,
 seen_at timestamptz not null default now(),first_seen timestamptz not null default now(),
 closed_at timestamptz,closed_by uuid,resolution text,primary key(env,subject,issue_key));
create table marketplace116.mapping(env text,subject text,listing text,sku text,kind text,target text,active boolean,revision int,variation_id text);
create table marketplace116.catalogue(listing text,sku text,alias text,variation text,target text,units int,issue text);
alter table public.components add column id text,add column name text,add column sku text,add column category text;
alter table public.assemblies add column id text,add column name text,add column sku text,add column kind text;
alter table marketplace116a.manual_sync_runs add column lease uuid,add column lease_until timestamptz;
alter table marketplace116a.manual_sync_orders add column reference text,add column order_date date,add column outcome jsonb,
 add column buyer_keys text[],add column prepared jsonb;

-- Complete the minimal manual-sync and finance shapes from the preceding real refund job.
do $$
declare actor uuid:=(select user_id from public.admin_members limit 1);
 sid uuid:=(select run_id from marketplace116a.manual_sync_orders limit 1);
 ad text:='Advertising evidence unavailable';
 missing text:='eBay returned no exact match. Check the reference in Seller Hub.';
 discount text:='The eBay discount differs from a protected local discount. Review the pricing basis.';
 x record; doc jsonb; tx jsonb; raw jsonb; msg text; ref text; reported jsonb;
begin
 perform set_config('request.jwt.claim.sub',actor::text,true);
 update marketplace116a.manual_sync_orders t set reference=o.reference,order_date=o.order_date,
  provider=t.provider||'{"trackingUnavailable":false}'::jsonb,
  outcome=jsonb_build_object('state','updated','issues',jsonb_build_array(
   'eBay payment or refund status differs from the recorded order. Review payment evidence.',ad,
   'Refund evidence needs review against the original payment and local refund record.'))
  from public.orders o where t.order_id=o.id;
 for x in select o.*,f.document,f.revision from public.orders o join public.order_financial_records f on f.order_id=o.id
   where o.reference in ('DEMO-5','DEMO-6','DEMO-7','DEMO-8')
 loop
  ref:='99-00000-0000'||right(x.reference,1);
  reported:=jsonb_build_object('id','vanguard-organic-zero','category','advertising','state','confirmed',
   'method','fixed','direction','charge','actualMinor',0,'source','Admin verified zero fee against: eBay orders and transaction exports 2026-12-01 / '||ref);
  if x.reference='DEMO-5' then
   -- The previous synthetic sale keeps the marketplace fee first. Locate
   -- advertising by category so a change of ordering cannot drop the net fee.
   select jsonb_set(jsonb_set(x.document,'{fees}',jsonb_agg(
      case when fee->>'category'='advertising' then reported else fee end order by ordinal)),
    '{discount}','{"kind":"included","minor":0}') into doc
   from jsonb_array_elements(x.document->'fees') with ordinality charges(fee,ordinal);
   perform expect(doc->'fees' @> '[{"category":"marketplace","actualMinor":30}]','net fee preserved in synthetic receipt');
   perform public.command63_financial_save(x.id,x.revision,'fixture',gen_random_uuid(),doc);
   continue;
  end if;
  update public.orders set external_reference=ref,items='[{"quantity":1,"lineTotal":500}]' where id=x.id;
  delete from marketplace116.link where order_id=x.id;
  if x.reference='DEMO-7' then
   insert into marketplace116a.order_archive values(x.id);
   msg:=missing;
   raw:=jsonb_build_object('issue',missing);
   insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
    values('production','fixture','local:'||x.id,ref,'local-order','eBay returned no record for this order reference.');
  else
   raw:=jsonb_build_object('ref',ref,'buyerTotal',500,'subtotal',550,'discount',50,'customerPostage',0,
    'payment','PAID','fulfilment','FULFILLED','cancellation','NONE_REQUESTED','trackingUnavailable',false,
    'hasAdditionalTax',false,'lines','[{"quantity":1,"discounted":500,"mappingIssue":null}]'::jsonb,'refunds','[]'::jsonb);
   tx:=jsonb_build_object('kind','SALE','direction','CREDIT','ref',ref,'id',ref,'amount',90,'type','Transaction fees','status','PAYOUT');
   insert into marketplace116a.manual_sync_evidence values(sid,ref,ref,tx);
   insert into marketplace116.financial_evidence values('production','fixture',ref,tx,now(),'legacy',null);
   insert into marketplace116a.vanguard_promotion values('fixture',ref,true,'owner-report',now(),x.order_date,'synthetic');
   doc:=x.document||jsonb_build_object('feesComplete',true,'actualPaidMinor',500,'postageMinor',0,
    'paymentBreakdownBasis','customer_gross','adjustments','[]'::jsonb,'discount','{"kind":"included","minor":50}'::jsonb,
    'fees',jsonb_build_array(jsonb_build_object('category','marketplace','state','confirmed','actualMinor',90,'source','Signed eBay Finances evidence · '||ref),reported));
   msg:=ad;
   if x.reference='DEMO-8' then
    msg:=discount;
    doc:=doc||'{"paymentBreakdownBasis":"seller_net","actualPaidMinor":600,"discount":{"kind":"percent","minor":0,"percentage":"20"}}'::jsonb;
   end if;
   perform public.command63_financial_save(x.id,x.revision,'fixture',gen_random_uuid(),doc);
  end if;
  insert into marketplace116a.manual_sync_orders(run_id,order_id,reference,external_ref,order_date,provider,finished_at,outcome)
    values(sid,x.id,x.reference,ref,x.order_date,raw,now(),jsonb_build_object('state','attention','issues',jsonb_build_array(msg)));
 end loop;
 insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail,seen_at)
  select 'production','fixture','manual-sync:'||t.order_id,t.external_ref,'local-order',t.outcome#>>'{issues,0}',t.finished_at
   from marketplace116a.manual_sync_orders t;
 insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
  select env,subject,issue_key,others.ref,kind,detail from
   (select 'sandbox' as env,subject,issue_key,s.ref,kind,detail from marketplace116a.issues s where s.ref='99-00000-00006'
    union all select env,'other',issue_key,s.ref,kind,detail from marketplace116a.issues s where s.ref='99-00000-00006'
    union all select 'production','fixture','other','99-00000-00006','fulfilment',ad) others;
end$$;

-- Mirror the approved pricing case with a synthetic identity and immutable synthetic ledger.
do $$
declare oid uuid:=(select id from public.orders where reference='DEMO-8');
 sid uuid:=(select run_id from marketplace116a.manual_sync_orders where order_id=oid);
 doc jsonb; tx jsonb;
begin
 delete from marketplace116a.vanguard_promotion where ref='99-00000-00008';
 update public.orders set subtotal_pence=718,total_pence=718,items='[{"quantity":2,"lineTotal":718,"unitPrice":359,"productId":"cde-022"}]' where id=oid;
 update marketplace116a.manual_sync_orders set provider=provider||'{"buyerTotal":718,"subtotal":798,"discount":80,"marketplaceTax":null,
   "lines":[{"quantity":2,"discounted":718,"mappingIssue":null,"mappedSku":"AI-CAP-CDE-225P-223J-200V-S01"}]}' where order_id=oid;
 update marketplace116a.manual_sync_evidence set evidence=evidence||'{"amount":134}' where tx_id='99-00000-00008';
 update marketplace116.financial_evidence set source=source||'{"amount":134}' where transaction_id='99-00000-00008';
 for tx in select value from jsonb_array_elements('[
   {"id":"SYNTH-AD","kind":"NON_SALE_CHARGE","type":"Ad fee","direction":"DEBIT","amount":43,"status":"PAYOUT","ref":"99-00000-00008"},
   {"id":"SYNTH-LABEL","kind":"SHIPPING_LABEL","type":"Postage","direction":"DEBIT","amount":91,"status":"PAYOUT","ref":"99-00000-00008"}]')
 loop
  insert into marketplace116a.manual_sync_evidence values(sid,tx->>'id',tx->>'ref',tx);
  insert into marketplace116.financial_evidence values('production','fixture',tx->>'id',tx,now(),'legacy',null);
 end loop;
 update public.order_financial_records set document=document||'{"actualPaidMinor":799,"feesComplete":false,
   "fees":[{"category":"marketplace","state":"estimated","actualMinor":134},{"category":"advertising","state":"confirmed","actualMinor":43,"chargeReference":"ebay116:advertising:SYNTH-AD"}],
   "lines":[{"quantity":2,"unitPriceMinor":359,"productId":"cde-022","priceBasis":"net","discountMinor":0}]}'
 where order_id=oid returning document into doc;
 update public.order_financial_revisions set after_document=doc where order_id=oid;
 update public.order_financial_requests set result=jsonb_set(result,'{document}',doc) where order_id=oid;
end$$;
