import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {PGlite} from '@electric-sql/pglite';
import {projectOrder} from './functions/orders.mjs';
import {reviewCommercial,importProof,exactAdvertisingReference,billingAdvertising} from './functions/commercial.mjs';
import {buildSyncChange} from './functions/manual-sync.mjs';

const gbp=n=>({currency:'GBP',value:String(n)});
const suiteStart=performance.now();
const actor='10000000-0000-4000-8000-000000000001';
const order={orderId:'10-12345-10101',creationDate:'2026-11-20T12:00:00.000Z',orderPaymentStatus:'PAID',orderFulfillmentStatus:'FULFILLED',
 cancelStatus:{cancelState:'NONE_REQUESTED'},pricingSummary:{total:gbp(9.99),deliveryCost:gbp(1),priceDiscount:gbp(1.01),tax:gbp(0)},
 buyer:{username:'fixture-buyer'},paymentSummary:{payments:[{paymentStatus:'PAID',paymentDate:'2026-11-20T12:01:00Z'}]},
 lineItems:[{lineItemId:'L1',legacyItemId:'54321',title:'Part',sku:'fixture-sku',quantity:2,lineItemCost:gbp(10),discountedLineItemCost:gbp(8.99)}],
 fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Fixture only',contactAddress:{countryCode:'GB',addressLine1:'Fixture Lane',postalCode:'AB12 3CD'}}}}]};
const catalogue=[{listing:'54321',sku:'fixture-sku',target:'part',units:1}];
const offer=raw=>projectOrder(raw,catalogue,[],null);
const review=reviewCommercial(order,offer(order));
assert.deepEqual(review.issues,[]);
assert.equal(review.mode,'historical');
const newRaw={...order,orderId:'10-12345-10102',orderFulfillmentStatus:'NOT_STARTED'};
assert.equal(reviewCommercial(newRaw,offer(newRaw)).mode,'new');
assert.deepEqual(reviewCommercial(newRaw,offer(newRaw)).issues,[]);
assert(reviewCommercial({...order,cancelStatus:{}},offer({...order,cancelStatus:{}})).issues.length);
assert(reviewCommercial(order,projectOrder(order,[{...catalogue[0],units:2}],[],null)).issues[0].includes('accepted measured'));
assert.equal(exactAdvertisingReference({references:[{referenceType:'item_id',referenceId:'L1'}]},new Set([order.orderId]),new Map([['L1',order.orderId]])),null);
assert.equal(exactAdvertisingReference({references:[{referenceType:'order_id',referenceId:order.orderId}]},new Set([order.orderId]),new Map()),order.orderId);
const sale={id:'tx-1',ref:order.orderId,type:'Transaction fees',amount:100};
const ad=billingAdvertising({feeType:'AD_FEE',orderId:order.orderId,billingTransactionId:'billing-fx',bookingEntry:'DEBIT',amount:gbp(.25)});
assert.equal(ad.amount,25);
assert.equal(billingAdvertising({feeType:'AD_FEE',listingId:'54321',billingTransactionId:'billing-fx',amount:gbp(.25)}),null);
const ids=i=>'10000000-0000-4000-8000-'+String(i).padStart(12,'0');
const proof=(raw,i,evidence=[])=>importProof({raw,row:offer(raw),review:reviewCommercial(raw,offer(raw)),requestId:ids(i+100),
 tracking:raw.orderFulfillmentStatus==='FULFILLED'?[{carrier:'Fixture Post',tracking:'fixture-ref'}]:[],keys:[],evidence,complete:true});
const history=proof(order,1,[sale,ad]);
assert.equal(history.document.lines[0].discountMinor,1);
assert.equal(history.document.discount.minor,101);
assert.equal(history.document.fees.reduce((n,x)=>n+x.actualMinor,0),125);

const db=new PGlite();
await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema auth;create schema marketplace116;create schema marketplace116a;create schema ironclad69;create schema quartermaster79;
 create function auth.uid() returns uuid language sql stable as $$ select '${actor}'::uuid $$;
 create table public.admin_members(user_id uuid primary key);
 insert into public.admin_members values('${actor}');
 create table public.components(id text primary key,active boolean,individually boolean,product_content jsonb,name text,sku text,manufacturer text,specs jsonb,description text);
 insert into public.components values('part',true,true,'{}','Fixture part','fixture-sku','','{}','');
 create table public.assemblies(id text primary key,active boolean,kind text,name text,sku text);
 create table public.assembly_bom(assembly_id text,component_id text,quantity int);
 create table public.orders(id uuid primary key default gen_random_uuid(),reference text default gen_random_uuid()::text,request_id uuid unique,request_hash text,
 sales_channel text,external_reference text,order_date date,internal_notes text,subtotal_pence bigint,delivery_pence bigint,total_pence bigint,currency text default 'GBP',
 customer jsonb,delivery jsonb,items jsonb,payment_status text,paid_at timestamptz,fulfillment_applied_at timestamptz,
 confirmation_email_status text,status_history jsonb,status text,refunded_pence bigint,dispatch_details jsonb,updated_at timestamptz,
 external_reference_key text generated always as(lower(external_reference)) stored,
 unique(sales_channel,external_reference_key));
 create table marketplace116.connection(env text,subject text,expires_at timestamptz);
 insert into marketplace116.connection values('production','fixture-seller',now()+interval '1 year');
 create table marketplace116.link(env text,subject text,ref text,order_id uuid,evidence jsonb,primary key(env,subject,ref));
 create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
 create table marketplace116a.alpha_context(transaction_id xid8,actor uuid,external_ref text,request_id uuid);
 create table marketplace116a.buyer_links(order_id uuid,identity_key text,primary key(order_id,identity_key));
 create table marketplace116a.privacy_events(identity_keys text[]);
 create table marketplace116a.manual_sync_runs(id uuid,actor uuid,subject text,started_at timestamptz,finished_at timestamptz,finance_from timestamptz,finance_next timestamptz);
 create table marketplace116a.manual_sync_orders(run_id uuid,order_id uuid,external_ref text,provider jsonb,finished_at timestamptz);
 create table quartermaster79.packing(order_id uuid,state text);
 create function marketplace116a.alpha_allowed(text,text,text,uuid,uuid) returns boolean language sql as $$ select false $$;
 create function public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb) returns jsonb language sql as $$ select '{"checked":0}'::jsonb $$;
 create table public.fixture_finance(order_id uuid primary key,document jsonb);
 create table public.fixture_stock(on_hand int);
 insert into public.fixture_stock values(8);
 create function public.apply_order_inventory(items jsonb) returns void language plpgsql as $func$
 begin update public.fixture_stock set on_hand=on_hand-(select sum((x->>'quantity')::int) from jsonb_array_elements(items)x)
  where on_hand>=(select sum((x->>'quantity')::int) from jsonb_array_elements(items)x);
  if not found then raise exception 'Insufficient stock';end if;end $func$;
 create function ironclad69.average_order_lines(jsonb,xid8,boolean) returns jsonb language sql as $$
 select '[{"line_index":0,"component_id":"part","quantity":2,"unit_micro":1330000}]'::jsonb $$;
 create function public.command63_finance_basis(public.orders) returns text language sql as $$ select repeat('a',64) $$;
 create function public.command63_financial_save(p_order uuid,bigint,text,uuid,doc jsonb) returns jsonb language plpgsql as $func$
 begin if (doc->>'currency')<>'GBP' then raise exception 'Invalid financial evidence';end if;
 insert into public.fixture_finance values(p_order,doc);return '{"outcome":"committed"}';end $func$;
`);
await db.exec(await readFile(new URL('./migration.sql',import.meta.url),'utf8'));
const stage=async(i,p)=>db.query('select public.marketplace116b_stage_commercial($1,$2,$3,$4)',[actor,ids(i),'fixture-seller',JSON.stringify(p)]);
const commit=async(i,stock)=>(await db.query('select public.marketplace116b_commit_commercial($1,$2) as result',[ids(i),stock])).rows[0].result;
const count=async table=>(await db.query('select count(*)::int as n from '+table)).rows[0].n;
const stock=async()=>(await db.query('select on_hand from public.fixture_stock')).rows[0].on_hand;
await stage(1,history);
const recorded=await commit(1,'accounted');
assert.equal(recorded.duplicate,false);
assert.equal(await stock(),8);
const hist=(await db.query('select status,delivery,confirmation_email_status from public.orders where id=$1',[recorded.id])).rows[0];
assert.deepEqual(hist,{status:'completed',delivery:{},confirmation_email_status:'legacy'});
assert.equal(await count('public.fixture_finance'),1);
assert.equal((await commit(1,'accounted')).id,recorded.id);
await assert.rejects(commit(1,'deduct'));
await stage(2,proof(newRaw,2));
const current=await commit(2,'deduct');
assert.equal(await stock(),6);
assert.equal((await db.query('select status from public.orders where id=$1',[current.id])).rows[0].status,'pending');
assert.equal(await count('public.fixture_finance'),2);
await stage(3,proof(order,3));
assert.equal((await commit(3,'deduct')).duplicate,true);
assert.equal(await stock(),6);
const failure=proof({...newRaw,orderId:'10-12345-10103'},4);failure.document.currency='USD';
await stage(4,failure);
await assert.rejects(commit(4,'deduct'));
assert.equal(await stock(),6);
assert.equal(await count('public.orders'),2);
const otherHistory=proof({...order,orderId:'10-12345-10104'},5);
await stage(5,otherHistory);await commit(5,'deduct');assert.equal(await stock(),4);
assert.equal(await count('public.fixture_finance'),3);
const caseKey='a'.repeat(64);
await db.query('insert into marketplace116a.privacy_events values($1)',[[caseKey]]);
const privacyOrder=proof({...order,orderId:'10-12345-10105'},6);privacyOrder.keys=[caseKey];
await stage(6,privacyOrder);await assert.rejects(commit(6,'accounted'));
assert.equal(await count('public.orders'),3);
await db.query('insert into marketplace116a.manual_sync_runs values($1,$2,$3,now(),null,now(),now())',[ids(33),actor,'fixture-seller']);
await db.query('insert into marketplace116a.manual_sync_orders values($1,$2,$3,$4,null)',[ids(33),current.id,newRaw.orderId,
 JSON.stringify({ref:newRaw.orderId,cancellation:'NONE_REQUESTED',fulfilment:'FULFILLED',payment:'PAID',buyerTotal:999,customerPostage:100,tracking:[{carrier:'Fixture Post',tracking:'new-fixture-ref'}]})]);
const updated=(await db.query('select public.marketplace116b_apply_fulfilment($1,$2) result',[ids(33),current.id])).rows[0].result;
assert.equal(updated.status,true);
assert.equal(await stock(),4);
assert.equal((await db.query(`select has_function_privilege('anon','public.marketplace116b_commit_commercial(uuid,text)','execute') permitted`)).rows[0].permitted,false);
console.log('Integrated fixture passed: historical skip/deduct, new sale, canonical fulfilment, atomic financial failure, privacy and duplicate protection; duration '+Math.round(performance.now()-suiteStart)+' ms');
await db.close();
