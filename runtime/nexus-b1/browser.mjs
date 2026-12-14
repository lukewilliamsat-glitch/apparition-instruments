import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {setup} from './setup.mjs';
const root=resolve('../build'),local=process.env.NEXUS_WASM;
const db=local?new (await import('@electric-sql/pglite')).PGlite():new (await import('pg')).default.Client();
if(!local){
 assert.equal(process.env.PGDATABASE,'nexus_fixture');
 assert.equal(process.env.PGHOST,'127.0.0.1');
 await db.connect();
}
const exec=s=>local?db.exec(s):db.query(s);
if(local)for(const s of setup)await exec(s);
else await exec("select set_config('request.jwt.claim.sub','11000000-1111-4111-8111-111111111111',false)");
const calls=[],errors=[];
const id='11000000-1111-4111-8111-000000000001';
const sql=async(s,p)=>(await db.query(s,p)).rows[0].v;
const token='isolated-'+crypto.randomUUID();
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),path=url.pathname;
 try{
  if(path==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><link rel="icon" href="data:,"><button id="read">Load Orders</button><table><tr><td></td></tr></table><main></main><section id="omni"></section>');
  if(path.startsWith('/rest/v1/rpc/')){
   if(req.headers.authorization!=='Bearer '+token||req.method!=='POST')return res.writeHead(403).end();
   const fn=path.split('/').pop();calls.push(fn);
   let raw='';for await(const chunk of req)raw+=chunk;
   const b=JSON.parse(raw);
   let v;
   if(fn==='command63_financial_read')v=await sql('select command63_financial_read($1) v',[b.p_order_id]);
   else if(fn==='command63_financial_save')v=await sql('select command63_financial_save($1,$2,$3,$4,$5) v',
     [b.p_order_id,b.p_expected_revision,b.p_order_basis_hash,b.p_request_id,JSON.stringify(b.p_document)]);
   else if(fn==='command63_financial_nexus')v=await sql('select command63_financial_nexus($1,$2,$3,$4,$5,$6) v',
    [b.p_order_ids??null,b.p_from??null,b.p_to??null,b.p_expected??null,b.p_cursor_day??null,b.p_cursor_id??null]);
   else throw Error('Unexpected RPC '+fn);
   return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(v));
  }
  const f=resolve(root,'.'+path);
  if(!f.startsWith(root+'/')||!f.endsWith('.mjs'))throw Error('Unexpected asset '+path);
  res.writeHead(200,{'Content-Type':'text/javascript'}).end(readFileSync(f));
 }catch(e){errors.push(e.message);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;
try{
 if(!local){await exec("truncate ironclad69.opening_evidence,ironclad69.batches,order_financial_revisions,order_financial_requests,orders,order_financial_records,quartermaster79.historical_packaging,quartermaster79.packing,marketplace116a.order_archive,watchtower_b.test_orders,ironclad69.samples");await exec(setup.at(-1));}
 const item=await sql("select items->0 v from orders where id=$1",[id]);
 // Isolate one sale within its own report period. No change to financial basis.
 await db.query("update orders set order_date='2026-11-01' where id=$1",[id]);
 await exec('set role authenticated');
 browser=await chromium.launch(local?{executablePath:process.env.CHROME}:{});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
 page.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url());});
 await page.route('https://**',route=>route.abort());
 page.setDefaultTimeout(7000);
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async({id,item,token})=>{
  const {register,paintCell,preview}=await import('/admin/orders/nexus.mjs');
  const {mountFinancialOrder}=await import('/admin/orders/financial-order.mjs');
  const {createFinancialRepository}=await import('/admin/orders/financial-record.mjs');
  const {createSummaryLoader,summaryState}=await import('/admin/orders/summary-loader.mjs');
  const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text}),money=n=>'£'+(n/100).toFixed(2);
  const {financeRepository}=await import('/admin/omniscience/watchtower-repository.mjs');
  const cfg={auth:{accessToken:async()=>token},config:{url:'https://fixture.supabase.co',publishableKey:'sb_publishable_fixture'},
   request:(url,options)=>{if(!url.startsWith('https://fixture.supabase.co/rest/v1/rpc/'))throw Error(url);return fetch(new URL(url).pathname,options);}};
  const order={id,reference:'AI-010051',channel:'EBAY',items:[item],pricing:{total:399,delivery:0},paymentStatus:'paid',refundedPence:0,orderDate:'2026-11-01'};
  const repo=()=>createFinancialRepository(cfg);
  const loader=createSummaryLoader({read:()=>register(repo(),[order]),onStatus:m=>window.statusText=m,
   onRows:(_,rows)=>{
    const summaryCell=document.querySelector('td');summaryCell.replaceChildren();
    window.current=rows[0].summary;paintCell({summaryCell,summary:window.current,el,money,summaryState});
   }});
  document.querySelector('button').onclick=async()=>{
   loader.invalidate();await loader.load([id]);
   window.detail?.dispose();
   window.detail=mountFinancialOrder({order,root:document.querySelector('main'),repository:repo()});
   const report=await financeRepository(cfg).orders({from:'2026-11-01',to:'2026-11-01'},null,new AbortController().signal);
   window.omni=report.rows[0].currentEvidence;document.querySelector('#omni').textContent=JSON.stringify(window.omni);
   window.preview=(await preview([order],repo()))[0].nexusPreview;
  };
 },{id,item,token});
 for(const n of [145,155]){
  if(n===155)await exec("reset role;delete from quartermaster79.historical_packaging where order_id='"+id+"';set role authenticated");
  const start=calls.length;
  await page.evaluate(()=>window.preview=null);
  await page.click('#read');
  await page.waitForFunction(()=>window.preview&&document.querySelector('[data-evidence]'));
  const v=await page.evaluate(()=>({body:document.body.innerText,detail:document.querySelector('[data-evidence]').dataset.evidence,
   dirty:detail.session.snapshot().dirty,summary:current,omni,preview}));
  assert.equal(v.dirty,false);assert.equal(v.summary.evidence,v.detail);assert.equal(v.omni.evidence,v.detail);
  assert.equal(v.omni.basis,v.summary.basis);assert.equal(v.omni.contribution,n);assert.equal(v.summary.contribution??v.summary.partial.amount,n);
  assert.ok(v.body.split(n===145?'£1.45':'£1.55').length>=3,v.body);
  assert.equal(v.preview,n===145?'Estimated · £1.45':'Incomplete');
  assert.equal(calls.length-start,5);
  console.log(n,v.omni.kind,v.detail,'Orders, ECLIPSE, OMNISCIENCE, Marketplace preview, clean draft, 5 calls');
 }
 await page.getByLabel('Ad fee (£GBP)',{exact:true}).fill('0.28');
 await page.waitForFunction(()=>detail.session.snapshot().dirty);
 assert.match(await page.locator('main').innerText(),/Local preview/);
 await page.getByRole('button',{name:'Save financial record'}).click();
 await page.waitForFunction(()=>detail.session.snapshot().record.revision===2&&!detail.session.snapshot().dirty);
 await page.waitForFunction(()=>document.querySelector('[data-evidence]'));
 await page.getByRole('button',{name:'Reload saved record'}).click();
 await page.waitForFunction(()=>detail.session.snapshot().status==='ready'&&document.querySelector('[data-evidence]'));
 assert.equal(await page.getByLabel('Ad fee (£GBP)',{exact:true}).inputValue(),'0.28');
 assert.equal(calls.filter(x=>x==='command63_financial_save').length,1);
 await page.getByLabel('Ad fee (£GBP)',{exact:true}).fill('0.00');
 assert.equal(await page.getByRole('button',{name:'Save financial record'}).isDisabled(),true);
 await page.getByLabel('Ad fee (£GBP) zero-fee statement or receipt reference',{exact:true}).fill('Statement DEC-051');
 await page.getByRole('button',{name:'Save financial record'}).click();
 await page.waitForFunction(()=>detail.session.snapshot().record.revision===3&&!detail.session.snapshot().dirty);
 assert.equal(await page.evaluate(()=>detail.session.snapshot().record.document.fees.find(f=>f.category==='advertising').source),
  'Admin verified zero fee against: Statement DEC-051');
 await exec('reset role');
 assert.equal(await sql('select count(*)::int v from order_financial_revisions where order_id=$1',[id]),2);
 console.log('Authenticated save, audited zero, and persisted reload OK');
 assert.deepEqual(errors,[]);console.log('Explicit edit dirty, no browser exceptions or failed requests.');
} catch(e){console.error(errors,calls);throw e;}
finally{await browser?.close();server.close();if(local)await db.close();else await db.end();}
