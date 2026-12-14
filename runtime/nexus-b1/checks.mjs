import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './setup.mjs';
import {calculateEconomicsV2} from '../build/admin/orders/economics-v2.mjs';
const local=process.env.NEXUS_WASM;
const db=local?new (await import('@electric-sql/pglite')).PGlite():new (await import('pg')).default.Client();
if(!local){
 assert.equal(process.env.PGDATABASE,'nexus_fixture');
 assert.equal(process.env.PGHOST,'127.0.0.1');
 await db.connect();
}
const query=async(s,p)=> (await db.query(s,p)).rows;
const exec=s=>local?db.exec(s):db.query(s);
const one=async(s,p)=>(await query('select '+s+' as v',p))[0].v;
const id='11000000-1111-4111-8111-000000000001';
const row=async()=> (await one('command63_financial_nexus(array[$1::uuid])',[id])).records[0];
const report=()=>one("command63_financial_nexus(null,'2026-12-01','2026-12-31')");
try{
 for(const s of setup)await exec(s);
 const fingerprint=()=>one("(select md5(string_agg(document::text,',' order by order_id)) from order_financial_records)");
 const before=await fingerprint();
 const r=await row();assert.equal(r.kind,'estimated',r.reason);
 assert.equal(r.calculation.contributionMinor,145);
 assert.equal(r.calculation.marginBps,3634);
 assert.deepEqual(await row(),r);
 const example=JSON.parse(readFileSync('example.json'));
 let cases=0;
 for(const [name,change] of Object.entries({
  default:d=>{},rounding:d=>d.lines[0].unitCostMicro=405000,
  percent:d=>{d.discount={kind:'percent',percentage:'50'};d.actualPaidMinor=199;},
  manual:d=>{d.discount={kind:'manual',minor:10};d.actualPaidMinor=389;},
  included:d=>d.discount={kind:'included',minor:20},
  pre:d=>{d.lines[0].priceBasis='before_discount';d.lines[0].discountMinor=20;d.actualPaidMinor=379;},
  seller:d=>Object.assign(d,{paymentBreakdownBasis:'seller_net',actualPaidMinor:419,marketplaceTaxMinor:20,marketplaceTaxState:'confirmed',marketplaceTaxSource:'statement'}),
  tax:d=>d.tax={state:'confirmed',minor:12,source:'invoice'},
  partialRefund:d=>d.adjustments=[{id:'refund',kind:'refund',minor:47,state:'confirmed',source:'receipt'}],
  refund:d=>d.adjustments=[{id:'refund',kind:'refund',minor:399,state:'confirmed',source:'receipt'}],
  reversal:d=>d.fees.push({...d.fees[1],direction:'credit',id:'credit',chargeReference:'credit',reverses:d.fees[1].id}),
  return:d=>d.returnCostCredit={state:'confirmed',minor:5,source:'stock'},
  combined:d=>{d.fees.pop();d.fees[0].includes=['advertising'];},
  rate:d=>Object.assign(d.fees[1],{actualMinor:null,method:'percentage',percentage:'50'}),
  zero:d=>d.fees[1].actualMinor=0,
  incomplete:d=>d.feesComplete=false,
  unknown:d=>d.costs.packaging=example.costs.packaging,
  settlement:d=>d.settlement={state:'confirmed',minor:286,source:'statement',adjustmentMinor:0,adjustmentSource:''},
  mismatch:d=>d.settlement={state:'confirmed',minor:290,source:'statement',adjustmentMinor:0,adjustmentSource:''},
  pass:d=>Object.assign(d,{marketplaceTaxMinor:30,marketplaceTaxSource:'receipt',marketplaceTaxState:'confirmed'})
 })){
  const d=structuredClone(r.document);change(d);
  const js=calculateEconomicsV2(d);
  const calc=async fn=>one("(select "+fn+"($1::jsonb,items,currency) from orders where id=$2)",[JSON.stringify(d),id]);
  await calc('command63_finance_validate');
  const sql=await calc('eclipse_finance.nexus_b1_calc');
  for(const key of ['netRevenueMinor','refundMinor','productRevenueMinor','knownFeesMinor','feesMinor','cogsMinor','directCostsMinor','settlementDifferenceMinor','contributionMinor']){
   if(name==='mismatch'&&key==='contributionMinor'){assert.equal(sql[key],null);assert.notEqual(js[key],null);continue;}
   assert.equal(sql[key],js[key],name+' '+key+' '+sql[key]+' vs '+js[key]);
  }cases++;
 }
 console.log('Legacy validator + V2 JS + NEXUS',cases,'policy cases passed, conflict suppression intentional');
 const bad=structuredClone(r.document);
 bad.fees[0].includes=['advertising'];
 await assert.rejects(one("(select eclipse_finance.nexus_b1_calc($1::jsonb,items,currency) from orders limit 1)",[JSON.stringify(bad)]));
 for(const count of [1,50,100,260]){
  const start=performance.now();
  const data=count===260?await report():await one('command63_financial_nexus(array(select id from orders order by id limit '+count+'))');
  console.log(count,'orders',Math.round(performance.now()-start),'ms',JSON.stringify(data).length,'bytes');
  assert.equal(data.records.length,count);
  if(count===50)assert.equal(data.records.filter(x=>x.savedDocument.costs.packaging.state==='unknown'&&x.calculation.contributionMinor===145).length,38);
  if(count===260){assert.equal(data.groups[0].estimatedMinor,145*260);assert.equal(data.groups[0].completeMinor,null);}
 }
 assert.equal(await fingerprint(),before);
 if(!local){
  const peer=new (await import('pg')).default.Client();
  await peer.connect();
  try{
   const base=await one('command63_financial_nexus(array[$1::uuid])',[id]);
   await peer.query('begin');
   await peer.query('update quartermaster79.historical_packaging set packaging_minor=13 where order_id=$1',[id]);
   assert.equal((await row()).calculation.contributionMinor,145);
   await peer.query('commit');
   await assert.rejects(one('command63_financial_nexus(array[$1::uuid],null,null,$2)',[id,base.scopeRevision]),{code:'40001'});
   await peer.query('update quartermaster79.historical_packaging set packaging_minor=10 where order_id=$1',[id]);
   console.log('Concurrent packing update hidden until commit, prior fingerprint rejected after commit');
  }finally{await peer.end();}
 }
 const original=await report();
 const change=async(s)=>exec(s.replaceAll('@',"'"+id+"'"));
 // Reuse actual read/save, optimistic revision, idempotent receipts and evidence lock.
 const changed=structuredClone(r.savedDocument);changed.fees[1].actualMinor=26;
 const save=async (request,doc,rev=1)=>one("command63_financial_save($1,$2,$3,$4,$5)",[id,rev,r.orderBasisHash,request,JSON.stringify(doc)]);
 const key=crypto.randomUUID();
 await exec('set role authenticated');
 assert.equal((await save(key,changed)).revision,2);
 assert.equal((await save(key,changed)).idempotent,true);
 assert.equal((await save(crypto.randomUUID(),changed)).outcome,'conflict');
 assert.equal((await one('command63_financial_read($1)',[id])).history.length,1);
 assert.equal((await row()).calculation.contributionMinor,143);
 await exec('reset role');
 await change("update quartermaster79.historical_packaging set packaging_minor=14 where order_id=@");
 await assert.rejects(save(crypto.randomUUID(),r.document,2),{code:'40001'});
 assert.equal((await row()).savedFinanceRevision,2);
 assert.equal(await one("(select count(*)::int from order_financial_revisions where order_id=$1)",[id]),1);
 await change("update quartermaster79.historical_packaging set packaging_minor=10 where order_id=@");
 assert.equal((await save(crypto.randomUUID(),example,2)).revision,3);
 await change("update orders set total_pence=400 where id=@");
 assert.equal((await row()).kind,'review');
 await change("update orders set total_pence=399 where id=@");
 const docChange=doc=>query('update order_financial_records set document=$1 where order_id=$2',[JSON.stringify(doc),id]);
 const known=structuredClone(example);
 Object.assign(known,{marketplaceTaxMinor:0,marketplaceTaxState:'confirmed',marketplaceTaxSource:'Invoice',tax:{state:'not_applicable',minor:null,source:''}});
 known.lines[0].costState='confirmed';known.lines[0].costSource='Invoice';
 known.costs.packaging={minor:10,state:'confirmed',source:'Manual invoice'};
 known.fees[1].actualMinor=0;known.fees[1].source='Admin verified zero fee against: Statement DEC-051';
 await docChange(known);
 assert.equal((await row()).kind,'complete');
 assert.equal((await report()).groups[0].completeMinor,169);
 known.feesComplete=false;await docChange(known);
 assert.equal((await row()).kind,'partial');
 known.feesComplete=true;known.lines[0].costSource='Approved raw material only';await docChange(known);
 assert.equal((await row()).kind,'partial');
 assert.equal((await row()).calculation.materialOnlyMinor,40);
 assert.equal((await row()).savedDocument.lines[0].costState,'confirmed');
 await docChange(example);
 console.log('Real save/read, replay, stale revision, changed basis, packing race, separate confirmed/estimated, material only and zero controls passed');
 await change("delete from quartermaster79.historical_packaging where order_id=@");
 let t=await row();assert.equal(t.calculation.partialMinor,155);assert.equal(t.calculation.contributionMinor,null);
 assert.equal((await report()).groups[0].estimatedMinor,259*145);
 await assert.rejects(one("command63_financial_nexus(null,'2026-12-01','2026-12-31',$1)",[original.scopeRevision]));
 await change("insert into quartermaster79.historical_packaging values(@,11,'confirmed',92)");
 assert.equal((await row()).kind,'review');
 await change("update quartermaster79.historical_packaging set postage_minor=null where order_id=@");
 assert.equal((await row()).calculation.contributionMinor,144);
 await change("insert into quartermaster79.packing values(@,'packed',10,@)");
 assert.equal((await row()).calculation.contributionMinor,145);
 await change("update order_financial_records set document=document||'{\"feesComplete\":true}'::jsonb where order_id=@");
 await change("update order_financial_records set document=document#-'{fees,1}' where order_id=@");
 assert.equal((await row()).kind,'partial');
 await change("delete from order_financial_records where order_id=@");
 assert.equal((await row()).calculation.cogsMinor,40);
 await change("update orders set items=jsonb_set(items,'{0,snapshot,matchedSetId}','1') where id=@");
 assert.equal((await row()).calculation.cogsMinor,null);
 await change("insert into ironclad69.samples values(@,'[{\"line_index\":0,\"quantity\":1,\"component_id\":\"cde-022\",\"batch_id\":\"fixture\",\"basis\":\"verified_physical_trace\",\"line_cost_minor\":45}]')");
 t=await row();assert.equal(t.calculation.cogsMinor,45);assert.equal(t.document.lines[0].costState,'confirmed');
 await exec("set fixture.failure='yes'");assert.equal((await row()).kind,'unavailable');await exec("set fixture.failure='no'");
 const mark=()=>one("watchtower_b_test_orders('mark',$1,'AI-010051')",[id]);
 await assert.rejects(mark());
 await change("update orders set sales_channel='DIRECT' where id=@;insert into marketplace116.link values(@)");
 await assert.rejects(mark());await change('delete from marketplace116.link where order_id=@');
 const cash=await one('(select sum(total_pence-refunded_pence) from orders)');
 await mark();assert.equal((await report()).groups[0].orders,259);
 assert.equal(await one('(select sum(total_pence-refunded_pence) from orders)'),cash);
 await change("insert into marketplace116a.order_archive values(@);update orders set sales_channel='WEBSITE',paid_at=now(),stripe_payment_intent_id='fixture' where id=@");
 await mark();assert.equal((await row()).archived,true);
 for(const [state,n] of [['partially_refunded',20],['refunded',399],['unpaid',0]]){
  await query('update orders set payment_status=$1,refunded_pence=$2 where id=$3',[state,n,id]);
  if(n)assert.equal((await row()).calculation.refundMinor,n);else assert.equal((await row()).kind,'notApplicable');
 }
 await assert.rejects(one('command63_financial_nexus(array[$1::uuid,$1::uuid])',[id]));
 await assert.rejects(one('command63_financial_nexus(array(select id from orders limit 101))'));
 for(const role of ['anon','service_role','authenticated']){
  await exec('set role '+role);
  await assert.rejects(query('select * from public.order_financial_records'));
  await assert.rejects(query('update public.orders set total_pence=0'));
  await assert.rejects(query("select eclipse_finance.nexus_b1_row(null)"));
  if(role==='authenticated'){
   assert.equal((await row()).kind,'notApplicable');
   await exec("set request.jwt.claim.sub='11000000-1111-4111-8111-111111111112'");
  }
  await assert.rejects(row());await exec('reset role');
 }
 await exec('grant select on public.order_financial_records to authenticated;set role authenticated');
 assert.equal(await one('(select count(*)::int from order_financial_records)'),0);
 await assert.rejects(one('command63_financial_read($1)',[id]),{code:'42501'});
 await assert.rejects(one('command63_financial_save($1,0,null,null,null)',[id]),{code:'42501'});
 await exec('reset role;revoke select on public.order_financial_records from authenticated');
 assert.equal(await one("(select prosecdef and provolatile='s' and 'search_path=\"\"'=any(proconfig) from pg_proc where proname='command63_financial_nexus')"),true);
 console.log('38 gaps, revision consistency, refunds, classification, archive, exact unit, conflicts, actor, bounds and grants passed');
}finally{if(local)await db.close();else await db.end();}
