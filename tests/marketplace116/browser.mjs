import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import assert from 'node:assert/strict';

const directory=resolve(process.argv[2]), fixture='/browser-fixture';
const server=createServer(async(req,res)=>{
 const {pathname}=new URL(req.url,'http://fixture.invalid');
 if(pathname===fixture){
  res.setHeader('Content-Type','text/html');
  res.end('<html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin/marketplace/marketplace.css"><main data-marketplace></main><script type="module" src="/fixture.mjs"></script></html>');return;
 }
 if(pathname==='/fixture.mjs'){
  res.setHeader('Content-Type','text/javascript');
  res.end(`import {mountMarketplace} from '/admin/marketplace/workspace.mjs';
   const ref='01-00000-00001',id='10000000-0000-4000-8000-000000000116';
   const local={id,reference:'AI-FIXTURE',external_reference:ref,total_pence:399,delivery_pence:99,subtotal_pence:300};
   const sample={ref,date:'2026-12-01',cost:399,lines:[{title:'Synthetic capacitor',sku:'alias',qty:1,mapping:{sku:'CAP-1'}}],fulfilment:'NOT_STARTED',issue:[],fingerprint:'synthetic'};
   window.calls=[];const overview={configured:true,connected:true,signing:false,seller:'Synthetic seller',automation:[{operation:'Order retrieval',enabled:false,minutes:5}],notifications:[]};
   mountMarketplace({document,root:document.querySelector('main'),client:async(action,data)=>{
    window.calls.push({action,data});
    if(action==='overview')return overview;
    if(action==='orders'){
     overview.notifications.push({order_id:id,reference:'AI-FIXTURE',status:'channel-only'});
     return {rows:[sample,{...sample,ref:'01-00000-00002',issue:['Mapping required']}],dispatched:1};
    }
    if(action==='defer'){overview.notifications[0].status='deferred';return {saved:true};}
    if(action==='import')return {results:[{id,ref,reference:'AI-FIXTURE'}]};
    if(action==='locals')return {rows:[local]};
    if(action==='compare')return {rows:[{local,provider:sample}]};
    return {};
   }});`);return;
 }
 try{
  const path=resolve(directory,'.'+pathname);
  if(!path.startsWith(directory+'/'))throw Error('outside fixture');
  res.setHeader('Content-Type',extname(path)==='.mjs'?'text/javascript':extname(path)==='.css'?'text/css':'text/html');
  res.end(await readFile(path));
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800}}); const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:'+server.address().port;
 await page.goto(origin+fixture);
 await page.getByText('Synthetic seller · EBAY_GB · production').waitFor();
 await page.getByRole('navigation',{name:'Marketplace sections'}).getByRole('button',{name:'Add new orders'}).click();
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('heading',{name:'Dispatch synchronisation complete'}).waitFor();
 assert.equal(await dialog.getByRole('button',{name:'Send selected dispatch emails'}).isDisabled(),true);
 await dialog.getByRole('checkbox',{name:'Select all notifications'}).check();
 await dialog.getByText('1 selected for review').waitFor();
 await dialog.getByRole('button',{name:'Send later'}).click();
 await dialog.waitFor({state:'detached'});
 await page.getByRole('checkbox',{name:'Select all displayed eligible orders'}).check();
 assert.equal(await page.getByRole('checkbox',{name:'Select 01-00000-00002',exact:true}).isDisabled(),true);
 await page.getByText('1 selected · £3.99',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Import selected orders'}).click();
 await dialog.getByRole('button',{name:'Confirm import'}).click();
 await page.getByText('1 orders recorded or already present.').waitFor();
 assert.equal((await page.evaluate(()=>window.calls.find(x=>x.action==='import').data.selection)).length,1);
 await page.getByRole('navigation').getByRole('button',{name:'Dispatch'}).click();
 await page.getByRole('button',{name:'Dispatch notifications'}).click();
 await dialog.getByText('deferred').waitFor();
 await dialog.getByRole('button',{name:'Close'}).click();
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('navigation').getByRole('button',{name:'Settings'}).click();
 await page.getByText('Order retrieval',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 assert.deepEqual(errors,[]);
 console.log('Desktop and mobile Marketplace fixtures passed, including eligible bulk import and durable deferred dispatch.');
} finally {
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
