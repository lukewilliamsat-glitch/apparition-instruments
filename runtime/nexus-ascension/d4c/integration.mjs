import pg from 'pg';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
assert.equal(process.env.PGDATABASE,'nexus_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new pg.Client();await db.connect();const q=s=>db.query(s);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
try{
 await q(`create table marketplace116.connection(env text primary key,subject text,seller text,secret uuid,expires_at timestamptz);
 create table marketplace116.financial_evidence(env text,subject text,transaction_id text,source jsonb not null,observed_at timestamptz not null default now(),primary key(env,subject,transaction_id));`);
 await q(read('../d4b/storage.sql'));await q(read('./preview.sql'));await q(read('./b1-overlay.sql'));
 await q("set request.jwt.claim.sub='11000000-1111-4111-8111-111111111111'");
 const id='11000000-1111-4111-8111-000000000001';
 // Synthetic fixture only. Capture stored amount/hash after selecting exact source ID.
 await q(`update public.orders set external_reference='11-11111-11111' where id='${id}';
 insert into marketplace116.connection values('production','seller-A','fixture',null,now()+interval '1 day');
 insert into marketplace116.link(env,subject,ref,order_id,evidence) values('production','seller-A','11-11111-11111','${id}','{}');
 update public.order_financial_records set document=jsonb_set(document,'{fees,1,source}','"Signed eBay Finances evidence · d4c-one"') where order_id='${id}';`);
 const before=(await q(`select md5(document::text) h from public.order_financial_records where order_id='${id}'`)).rows[0].h;
 const readRow=async()=> (await q(`select public.command63_financial_nexus(array['${id}'::uuid])->'records'->0 v`)).rows[0].v;
 let v=await readRow();assert.equal(v.kind,'review',JSON.stringify(v));assert.equal(v.advertisingEvidence.status,'review');assert.equal(v.calculation.contributionMinor,null);
 await q(`select marketplace116.d4_stage('production','seller-A','{"id":"d4c-one","ref":"11-11111-11111","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-order","refs":["11-11111-11111"]}}')`);
 v=await readRow();assert.equal(v.advertisingEvidence.status,'linked-amount');assert.equal(v.kind,'partial',JSON.stringify(v));assert.equal(v.calculation.contributionMinor,null);assert.equal(v.savedDocument.fees[1].actualMinor,24);
 assert.equal((await q(`select md5(document::text) h from public.order_financial_records where order_id='${id}'`)).rows[0].h,before);
 console.log('D4C B1 integrated projection: unresolved review, linked amount partial pending coverage, unchanged saved amount/document');
}finally{await db.end();}
