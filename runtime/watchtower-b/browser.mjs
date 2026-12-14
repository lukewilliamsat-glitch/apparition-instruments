import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.argv[2]);
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/fixture.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><main id="controls"></main><p id="message"></p><aside id="bulk"></aside><article id="retention"></article>');
 const f=resolve(root,'.'+path);
 try{if(!f.startsWith(root+'/'))throw Error('bad path');
 res.writeHead(200,{'Content-Type':extname(f)==='.mjs'?'text/javascript':'application/octet-stream'}).end(await readFile(f));}
 catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
let b;
try{
 b=await chromium.launch();const page=await b.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto(origin+'/fixture.html');
 await page.evaluate(async()=>{
  const {mountTestOrder,mountBulkArchive}=await import('/admin/orders/watchtower-b-test-orders.mjs');
  const {mountOrderRetention}=await import('/admin/orders/order-retention.mjs');
  const root=document.querySelector('#controls'),message=document.querySelector('#message');
  const order={id:'fixture-paid',reference:'TEST-PAID',channel:'WEBSITE'};
  let marked=false;const render=()=>{root.replaceChildren();mountTestOrder({root,order,marked,message,refresh:async()=>render(),request:async(action,id,confirmation)=>{
   if(id!==order.id||confirmation!==order.reference)throw Error('Wrong fixture identity');
   marked=action==='mark';return {test:marked};
  }});};
  render();
  const archiveRoot=document.querySelector('#bulk'),orders=[order,{id:'fixture-refund',reference:'TEST-REFUND',channel:'WEBSITE'}];
  const archived=new Set(['fixture-refund']);
  const renderBulk=()=>mountBulkArchive({root:archiveRoot,orders,archived,message,refresh:async()=>renderBulk(),request:async(selected)=>{
   if(selected.length!==1||selected[0].id!==order.id||selected[0].reference!==order.reference)throw Error('Invalid selection');
   archived.add(order.id);return {selected:1,newlyArchived:1};
  }});
  renderBulk();
  mountOrderRetention({root:document.querySelector('#retention'),order,archived:false,refresh:async()=>{},message,request:async(action)=>{
   if(action!=='preview')throw Error('Unexpected mutation');
   return {reference:order.reference,ownerApproved:true,deletable:false,checks:{payment:true,finance:true}};
  }});
 });
 const mark=page.getByRole('button',{name:'Mark as test order',exact:true});
 assert.equal(await mark.isEnabled(),false);
 await page.locator('#controls input').fill('WRONG');assert.equal(await mark.isEnabled(),false);
 await page.locator('#controls input').fill('TEST-PAID');await mark.click();
 await page.getByRole('button',{name:'Remove test classification'}).waitFor();
 await page.locator('#controls input').fill('TEST-PAID');await page.getByRole('button',{name:'Remove test classification'}).click();
 await mark.waitFor();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Archive 1 visible test orders'}).click();
 await page.getByText('1 test orders archived. Financial history unchanged.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Archive 1 visible test orders'}).count(),0);
 await page.getByRole('button',{name:'Review test order deletion'}).click();
 await page.getByText('Commercial evidence protects this order from permanent deletion.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Delete fictitious order'}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('Isolated browser: exact-reference classification, unmark, filtered bulk archive and protected deletion passed');
}finally{await b?.close();await new Promise(done=>server.close(done));}
