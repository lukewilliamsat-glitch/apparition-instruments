import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const mode=process.env.CORONATION_DB_MODE;
const root=process.argv[2];
let pool,db,client;
if(mode==='native'){
 const {Pool}=createRequire(import.meta.url)(process.env.CORONATION_PG_MODULE);
 pool=new Pool({host:'127.0.0.1',port:55478,database:'dominion78c_fixture',user:'postgres',max:6});
 client=await pool.connect();db=client;
 const proof=(await db.query('select current_database() name,current_setting(\'server_version\') version')).rows[0];
 assert.equal(proof.name,'dominion78c_fixture');assert.match(proof.version,/^17\.6/);
}else{
 const {PGlite}=await import('@electric-sql/pglite');db=new PGlite();
}
const statement=async query=>mode==='native'?db.query(query):db.exec(query);
const value=async (query,params=[]) => (await db.query(query,params)).rows[0]?.value;
const id='10000000-0000-4000-8000-000000000001';
const customer='10000000-0000-4000-8000-000000000002';
const paths=[resolve(root,'tests/dominion78c/unity.fixture.sql'),new URL('./candidate.sql',import.meta.url)];
const cap={productId:'cap',type:'component',currency:'GBP',sku:'AI-TEST-CAP-S01',quantity:4,unitPrice:303,
 snapshot:{componentId:'cap',specification:{Value:'0.047 µF'}}};
const quote=(items,code=null)=>value('select coronation122a.price($1,$2) value',[JSON.stringify(items),code]);
const draft={kind:'offer',state:'draft',name:'Fixture quantity offer',priority:20,data:{products:['cap'],categories:[],exclude:[],
 stacking:'exclusive',tiers:[{minimum:2,type:'percent',value:1000},{minimum:4,type:'percent',value:2000}]}};
const save=(rule,key=null,revision=0)=>value('select public.coronation122a_save_rule($1,$2,$3) value',[key,revision,JSON.stringify(rule)]);
const edit=async(rule,key)=>save(rule,key.id,key.revision);
const activate=async(rule,terms)=>edit({...rule,state:'active',...terms},await save(rule));
try{
 const reservationFixture=await readFile(paths[0],'utf8');
 await statement(mode==='native'?reservationFixture:reservationFixture.replace("'dominion78c_fixture'","'template1'"));
 await statement(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql stable as
 $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.admin_members(user_id uuid primary key);
 create table public.orders(id uuid primary key, items jsonb not null, total integer not null);
 create table public.components(id text primary key,category text,sku text,name text,active boolean,individually boolean,sale_price integer);
 insert into public.admin_members values('${id}');
 insert into public.components values ('cap','capacitors','AI-TEST-CAP-S01','Fixture Capacitor',true,true,303),
  ('jack','jacks','AI-TEST-JACK-S01','Fixture Jack',true,true,700);
 insert into public.inventory values('cap',8),('jack',8);
 select set_config('request.jwt.claim.sub','${id}',false);`);
 await statement(await readFile(paths[1],'utf8'));
 await statement(`set role authenticated;select set_config('request.jwt.claim.sub','${customer}',false);`);
 await assert.rejects(save(draft),/Admin membership/);
 await assert.rejects(value('select public.coronation122a_workspace() value'),/Admin membership/);
 await statement(`reset role;select set_config('request.jwt.claim.sub','${id}',false);`);
 await assert.rejects(save({...draft,data:{...draft.data,maximumRedemptions:1}}),/requires a code/);
 const offer=await activate(draft,{});
 await activate({...draft,name:'Future offer',data:{...draft.data,tiers:[{minimum:1,type:'percent',value:9000}]}},
  {state:'scheduled',startsAt:'2099-01-01T12:00:00Z'});
 assert.equal((await quote([{...cap,quantity:1}])).discountMinor,0);
 assert.equal((await quote([{...cap,quantity:2}])).discountMinor,61);
 const four=await quote([cap]);assert.equal(four.discountMinor,242);assert.equal(four.subtotalMinor,970);
 assert.deepEqual(four.items.map(line=>[line.unitPrice,line.quantity]),[[242,2],[243,2]]);
 assert.equal(four.items[0].snapshot.specification.Value,'0.047 µF');
 assert.equal(four.items.reduce((sum,line)=>sum+line.lineTotal,0),four.subtotalMinor);
 await assert.rejects(quote([{...cap,unitPrice:1}]),/price changed/);
 await assert.rejects(quote([cap],'EXPIRED'),/Code is unavailable/);
 const bundleDraft={kind:'bundle',state:'draft',name:'Fixture two-pack',priority:40,data:{products:[],categories:[],exclude:[],
  pricing:'fixed',priceMinor:550,parts:[{componentId:'cap',quantity:2}]}};
 const bundle=await activate(bundleDraft,{});
 const pack=await value('select coronation122a.resolve_pack($1,$2) value',[bundle.id,2]);
 assert.equal(pack.lineTotal,1100);
 assert.deepEqual(await value('select dominion78c.requirements($1) value',[JSON.stringify([pack,cap])]),{cap:8});
 const addon=await activate({...bundleDraft,kind:'addon',name:'Fixture compatible jack',data:{...bundleDraft.data,
  products:['cap'],priceMinor:650,parts:[{componentId:'jack',quantity:1}],instructions:'Fixture compatible add-on'}},{});
 const compatible=await value('select coronation122a.resolve_pack($1,$2,$3) value',[addon.id,1,'cap']);
 assert.equal(compatible.lineTotal,953);
 await assert.rejects(value('select coronation122a.resolve_pack($1,$2,$3) value',[addon.id,1,'jack']),/unavailable for that product/);
 const code=await activate({...draft,name:'Fixture one-use code',code:'TEST-ONE',data:{...draft.data,
  minimumSpendMinor:700,maximumRedemptions:1,tiers:[{minimum:1,type:'fixed',value:90}]}},{});
 await assert.rejects(quote([{...cap,quantity:2}],'TEST-ONE'),/Code is unavailable/);
 const coded=await quote([cap],'TEST-ONE');
 assert.equal(coded.codeRuleId,code.id);assert.equal(coded.discountMinor,360);
 await edit({...draft,state:'paused'},offer);
 async function checkout(conn,order,price){
  try{
   await conn.query('begin');
   await conn.query('insert into public.orders values($1,$2,$3)',[order,JSON.stringify(price.items),price.subtotalMinor]);
   await conn.query('insert into dominion78c.saved_orders values($1,$2)',[order,JSON.stringify(price.items)]);
   if(price.codeRuleId)await conn.query('select coronation122a.claim_code($1,$2,$3)',[order,price.codeRuleId,price.offers[0].revision]);
   await conn.query("select dominion78c.reserve($1,'2026-12-10T09:00Z','2026-12-10T09:15Z')",[order]);
   await conn.query('commit');
   return order;
  }catch(error){await conn.query('rollback');throw error;}
 }
 const row=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const connections=pool?await Promise.all([pool.connect(),pool.connect()]):[db];
 const race=async jobs=>pool?Promise.allSettled(jobs.map((job,i)=>job(connections[i]))):await (async()=>{
  const results=[];for(const job of jobs)results.push((await Promise.allSettled([job(db)]))[0]);return results;
 })();
 try{
  const results=await race([db=>checkout(db,row(11),coded),db=>checkout(db,row(12),coded)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.match(results.find(r=>r.status==='rejected').reason.message,/Code is unavailable/);
  assert.equal(Number(await value('select count(*) value from coronation122a.claims')),1);
  assert.equal(Number(await value('select count(*) value from public.orders')),1);
  const price=await quote([{...cap,quantity:4}]);
  const packed=await quote([pack]);
  const stockRace=await race([db=>checkout(db,row(13),price),db=>checkout(db,row(14),packed)]);
  assert.equal(stockRace.filter(r=>r.status==='fulfilled').length,1);
  assert.match(stockRace.find(r=>r.status==='rejected').reason.message,/available|stock/i);
  assert.equal(Number(await value('select count(*) value from public.orders')),2);
  assert.equal(Number(await value("select quantity value from public.inventory where component_id='cap'")),8);
  console.log(pool?'Native concurrent redemption and shared UNITY fixture reservation passed.':'Sequential rollback, eligibility and shared UNITY fixture smoke passed.');
 }finally{if(pool)for(const conn of connections)conn.release();}
}catch(error){
 console.error(error.message,error.where??'');
 process.exitCode=1;
}finally{if(pool){client.release();await pool.end();}else await db.close();}
