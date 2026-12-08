import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {buildSyncChange,syncTransaction,orderSnapshot} from './functions/manual-sync.mjs';
import {projectOrder} from './functions/orders.mjs';
const local={currency:'GBP',total:1000,postage:150,refund:0,payment:'paid',status:'completed',items:[{name:'Part',productId:'fixture-part',quantity:1,unitPrice:850}]};
const provider={ref:'fixture-1234',buyerTotal:1000,customerPostage:150,discount:100,cancellation:'NONE_REQUESTED',payment:'PAID',fulfilment:'FULFILLED'};
const transaction=(type,amount,id)=>({ref:provider.ref,type,amount,id,direction:'DEBIT'});
const sale=transaction('Transaction fees',82,'sale'), ad=transaction('Ad fee',23,'ad'), postage=transaction('Postage',76,'postage');
const input={local,provider,complete:true,book:{revision:0,orderBasisHash:'fixture'},recorded:{
 weighted:[{line_index:0,component_id:'fixture-part',quantity:1,unit_micro:2450000}],
 estimate:[{line_index:0,component_id:'fixture-part',quantity:1,unit_micro:9990000}],
 packaging:{minor:10,state:'confirmed',source:'QUARTERMASTER packing fixture'}
},evidence:[sale,ad,postage]};
const first=buildSyncChange(input);
assert.equal(first.document.discount.kind,'included');
assert.equal(first.document.discount.minor,100);
assert.equal(first.document.postageMinor,150);
assert.equal(first.document.costs.shipping.minor,76);
assert.equal(first.document.costs.packaging.minor,10);
assert.equal(first.document.lines[0].unitCostMicro,2450000);
assert.deepEqual(first.document.fees.map(f=>f.actualMinor),[82,23]);
const current={...input,book:{...input.book,document:first.document,orderBasisMatches:true}};
assert.equal(buildSyncChange(current).document,undefined);
assert.equal(buildSyncChange(current).outcome.state,'current');
assert.equal(buildSyncChange({...input,complete:false}).document,undefined);
assert.equal(buildSyncChange({...input,provider:{issue:'No exact match'}}).outcome.state,'attention');
assert.equal(buildSyncChange({...input,provider:{...provider,cancellation:null}}).outcome.issues[0],'The provider cancellation state is unavailable.');
assert.equal(buildSyncChange({...input,provider:{...provider,discount:null},evidence:[sale]}).outcome.unavailable,true);
const protectedBook=structuredClone(current.book);
protectedBook.document.fees[0].source='Recorded manually';
protectedBook.document.fees[0].actualMinor=55;
assert(buildSyncChange({...current,book:protectedBook}).outcome.issues.some(x=>x.includes('protected manual')));
assert.equal(protectedBook.document.fees[0].actualMinor,55);
const signedRefund={id:'tx-refund-1',ref:provider.ref,kind:'REFUND',refundId:'ref-1',amount:200,direction:'DEBIT',aggregateFeeMinor:0};
const refundOrder={...provider,refunds:[{id:'ref-1',minor:200,status:'REFUNDED'}]};
const refunded=buildSyncChange({...input,provider:refundOrder,evidence:[sale,ad,postage,signedRefund]});
assert.equal(refunded.document.adjustments[0].minor,200);
assert.equal(buildSyncChange({...input,provider:refundOrder,local:{...local,refund:200}}).document.adjustments[0].minor,200);
assert.equal(buildSyncChange({...input,provider:refundOrder}).document.adjustments.length,0);
const db=new PGlite();
await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema marketplace116;create schema marketplace116a;
 create table public.orders(id uuid primary key,reference text,external_reference text,order_date date,sales_channel text,
 currency text,items jsonb,total_pence bigint,subtotal_pence bigint,delivery_pence bigint,refunded_pence bigint,payment_status text,status text);
 create table public.admin_members(user_id uuid primary key);
 create table marketplace116.connection(env text primary key,subject text,expires_at timestamptz);
 create table marketplace116a.buyer_links(order_id uuid,identity_key text,primary key(order_id,identity_key));
 create table marketplace116a.privacy_events(identity_keys text[],matched_orders uuid[]);
 create table public.fixture_issues(k text,action text);
 create function public.marketplace116a_admin(actor uuid,env text,op text,p_data jsonb) returns jsonb language plpgsql
 as $f$ begin insert into public.fixture_issues values(coalesce(p_data->>'key',p_data->'rows'->0->>'key'),op);return 'true';end $f$;
 insert into public.admin_members values('10000000-0000-4000-8000-000000000001');
 insert into marketplace116.connection values('production','fixture-seller', now()+interval '1 year');
 insert into public.orders select gen_random_uuid(),'Fixture '||i,'fixture-'||i,current_date-60,'EBAY','GBP','[]',
 1000,850,150,0,'paid','completed' from generate_series(1,69)i;
`);
await db.exec(await readFile(new URL('./migration.sql',import.meta.url),'utf8'));
const actor='10000000-0000-4000-8000-000000000001',run='10000000-0000-4000-8000-000000000002',lease='10000000-0000-4000-8000-000000000003';
const rpc=async(operation,data={},r=null,l=null,a=actor)=>(await db.query(
 'select public.marketplace116b_manual_sync($1,$2,$3,$4,$5) result',[a,operation,r,l,JSON.stringify(data)])).rows[0].result;
assert.equal((await rpc('list')).total,69);
assert.equal((await rpc('list',{offset:60})).rows.length,9);
await assert.rejects(rpc('list',{},null,null,run));
assert.equal((await rpc('start',{status:'unchecked'},run)).run,run);
assert.equal((await rpc('progress',{},run)).orders,69);
for(let i=0;i<9;i++){
 const batch=await rpc('take',{},run,lease);
 assert.equal(batch.stage,'orders');
 assert.equal((await rpc('take',{},run,lease)).stage,'busy');
 for(const row of batch.rows)await rpc('observe',{id:row.order_id,provider:{ref:row.external_ref}},run,lease);
 await rpc('release',{},run,lease);
}
for(let i=0;i<3;i++){
 const window=await rpc('take',{},run,lease);
 assert.equal(window.stage,'finance');
 assert(new Date(window.through)-new Date(window.from)<=29*86400000);
 await rpc('advance',{failed:false},run,lease);await rpc('release',{},run,lease);
}
for(let i=0;i<12;i++){
 const batch=await rpc('take',{},run,lease);
 assert.equal(batch.stage,'apply');
 for(const row of batch.rows){
  const material=await rpc('material',{id:row.order_id},run,lease);
  assert(material.complete);
  await rpc('finish',{id:row.order_id,outcome:{state:'current',issues:[],fields:0}},run,lease);
 }
 await rpc('release',{},run,lease);
}
assert.equal((await rpc('take',{},run,lease)).stage,'done');
const receipt=await rpc('progress',{},run);
assert(receipt.done);
assert.equal(receipt.unchanged,69);
assert.equal((await rpc('list',{status:'current'})).total,69);
assert.equal((await db.query("select has_function_privilege('authenticated','public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb)','execute') as allowed")).rows[0].allowed,false);
await db.close();
console.log('Passed financial and database fixtures including all pages, historical windows, ownership, audit and retry guards');
