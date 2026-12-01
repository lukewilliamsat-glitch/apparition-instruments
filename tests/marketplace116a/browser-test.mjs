import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';

const dir=resolve(process.argv[2]);
const fixture=`
const {pathname}=location;
window.calls=[];
if(pathname.includes('market')){
 const {mountMarketplace}=await import('/admin/marketplace/workspace.mjs');
 const local=Array.from({length:73},(_,i)=>({id:String(i),reference:'AI-FIX-'+i,external_reference:'FIX-'+i,order_date:'2026-11-21',total_pence:450,delivery_pence:100,subtotal_pence:350}));
 const product={id:'cap',name:'Synthetic 47nF Capacitor',sku:'FIX-47',category:'capacitors'};
 const queue=[{order_id:'one',reference:'AI-FIX-DISPATCH',status:'channel-only'}];
 let connected=false,automation=[{operation:'Order retrieval',enabled:false,minutes:5,revision:1,canEnable:false}];
 window.connect=()=>{connected=true;};
 mountMarketplace({document,root:document.querySelector('main'),client:async(action,data)=>{
  window.calls.push({action,data});
  if(action==='overview')return {connected,configured:connected,seller:connected?'Synthetic seller':null,signing:false,automation,notifications:queue,
   catalogue:[{listing:'100000000001',target:'cap',sku:'FIX-LISTING',alias:'OLD-FIX',units:1}],mappingNames:{cap:product},mappings:[],issues:connected?[{issue_key:'order:FIX-001',ref:'FIX-001',kind:'mapping',detail:'100000000001 · FIX-LISTING · Missing mapping'}]:[]};
  if(action==='locals'){const at=data.offset||0;return {rows:local.slice(at,at+60),next:at?null:60,total:local.length};}
  if(action==='compare')return {rows:data.refs.map(id=>({local:local.find(r=>r.id===id),provider:null}))};
  if(action==='settings'){automation=[{...data.setting,revision:2,canEnable:false}];return {setting:automation[0]};}
  if(action==='products')return {rows:[product]};
  if(action==='mapping')return {mapping:data.mapping};
  if(action==='defer'){queue[0].status='deferred';return {saved:true};}
  return {rows:[]};
 }});
}
if(pathname.includes('iron')){
 const {mountArmoury}=await import('/admin/ironclad/app.mjs');
 const supplier={id:'fixture-supplier',name:'Synthetic supplier',active:true,currency:'GBP'};
 const header={id:'one',reference:'FIX-PO',supplier:supplier.name,supplier_id:supplier.id,state:'partial',purchase_date:'2026-11-20',
 currency:'GBP',method:'quantity',charges:{freight:315,duty:334},evidence:'Fixture supplier invoice',
 revision:1,ordered_qty:50,received_qty:20,total_minor:2057};
 const line={id:'one-line',component_id:'cap',name:'Synthetic 47nF Capacitor',sku:'FIX-47',quantity:50,received:20,merchandise_minor:1408,allocation_minor:649};
 mountArmoury(document.querySelector('main'),{
  read:async kind=>kind==='suppliers'?[supplier]:kind==='purchases'?[header]:kind==='purchaseChoices'?[line]:[],
  purchaseSummary:async()=>({one:{components:[line.name],componentCost:1408}}),
  purchaseRead:async()=>({header,lines:[line],payment:null,history:[]}),
  purchasePreview:async body=>{window.calls.push({action:'preview',body});return {previousTotalMinor:2057,totalMinor:2300,remainingDeltaMinor:91,consumedDeltaMinor:7,consumedUnits:2,preview:'fixture-preview'};},
  write:async(id,action,body)=>{window.calls.push({action,body});return {id:'one'};}
 });
}
if(pathname.includes('quarter')){
 const {mountHQ}=await import('/admin/quartermaster/hq.mjs');
 mountHQ({document,root:document.querySelector('main'),request:async()=>({schema:1,mode:'workshop',capabilities:{receive:true},rows:[
  {sku:'FIX-ENV',title:'Sample padded envelope',inner_mm:[14,10,1],outer_mm:[15,11,1],available:3,physical:3,archived:false}]})});
}
`;
const server=createServer(async(req,res)=>{
 const {pathname}=new URL(req.url,'http://fixture.invalid');
 if(pathname.startsWith('/fixture/')){
  res.setHeader('Content-Type','text/html');
  res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin/marketplace/marketplace.css"><link rel="stylesheet" href="/admin/ironclad/armoury.css"><link rel="stylesheet" href="/admin/quartermaster/workspace.css"><main class="armoury" data-marketplace></main><script type="module" src="/fixture.mjs"></script></html>');return;
 }
 if(pathname==='/fixture.mjs'){res.setHeader('Content-Type','text/javascript');res.end(fixture);return;}
 try{
  const file=resolve(dir,'.'+pathname);
  if(!file.startsWith(dir+'/'))throw Error();
  res.setHeader('Content-Type',extname(file)==='.mjs'?'text/javascript':extname(file)==='.css'?'text/css':'text/html');
  res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1240,height:800}}),origin='http://127.0.0.1:'+server.address().port,errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/fixture/market');
 const nav=page.getByRole('navigation',{name:'Marketplace sections'});
 await page.getByText('Connection pending',{exact:true}).waitFor();
 assert.equal(await page.locator('h1').count(),1);
 assert.equal(await page.locator('.market-cards button').count(),4);
 await nav.getByRole('button',{name:'Settings'}).click();
 assert.equal(await page.getByRole('checkbox',{name:'Enable Order retrieval'}).isDisabled(),true);
 await page.getByLabel('Minutes for Order retrieval').selectOption('15');
 await page.getByRole('button',{name:'Save Order retrieval'}).click();
 await page.getByText('Automation preference saved.').waitFor();
 assert.equal(await page.getByLabel('Minutes for Order retrieval').inputValue(),'15');
 await page.evaluate(()=>window.connect());
 await page.getByRole('button',{name:'Save Order retrieval'}).click();
 await page.getByText('Automation preference saved.').waitFor();
 await nav.getByRole('button',{name:'Product mappings'}).click();
 await page.getByRole('cell',{name:'Synthetic 47nF Capacitor',exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'100000000001'}).getAttribute('href'),'https://www.ebay.co.uk/itm/100000000001');
 await page.getByRole('button',{name:'Edit mapping'}).click();
 await page.getByLabel('Search product name, SKU or category').fill('47nF');
 await page.getByRole('button',{name:'Search catalogue'}).click();
 await page.getByRole('combobox',{name:'Apparition catalogue product'}).selectOption('cap');
 await page.getByRole('button',{name:'Save mapping'}).click();
 await page.getByText('Mapping saved.').waitFor();
 await nav.getByRole('button',{name:'Requires attention'}).click();
 await page.getByRole('button',{name:'Resolve mapping'}).click();
 assert.equal(await page.getByLabel('eBay seller SKU').inputValue(),'FIX-LISTING');
 await nav.getByRole('button',{name:'Sync existing orders'}).click();
 await page.getByRole('button',{name:'Select all filtered eligible orders'}).click();
 await page.getByText('73 selected · 73 filtered').waitFor();
 await page.getByRole('button',{name:'Retrieve matching eBay orders'}).click();
 await page.getByText('73 local orders reviewed.').waitFor();
 assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x.action==='compare').map(x=>x.data.refs.length)),[30,30,13]);
 await nav.getByRole('button',{name:'Dispatch'}).click();
 await page.getByRole('button',{name:'Dispatch notifications'}).click();
 const dialog=page.getByRole('dialog');
 assert.equal(await dialog.getByRole('button',{name:'Send selected dispatch emails'}).isDisabled(),true);
 await dialog.getByRole('checkbox',{name:'Select all notifications'}).check();
 await dialog.getByRole('button',{name:'Send later'}).click();await dialog.waitFor({state:'detached'});
 await page.setViewportSize({width:390,height:840});
 await nav.getByRole('button',{name:'Overview'}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);

 await page.goto(origin+'/fixture/iron?view=purchases');
 await page.getByRole('cell',{name:'£3.15',exact:true}).waitFor();
 await page.getByRole('cell',{name:'£0.4114',exact:true}).waitFor();
 await page.getByRole('button',{name:'Review purchase'}).click();
 await page.getByText('Import duty £3.34').count();
 await page.getByRole('button',{name:'Edit purchase'}).click();
 assert.equal(await page.getByLabel('Purchased component',{exact:true}).isDisabled(),true);
 await page.getByLabel('Component cost for the full quantity (£GBP)').fill('16.51');
 await page.getByLabel('Correction reason').fill('Fixture invoice corrected');
 await page.getByRole('button',{name:'Review financial impact'}).click();
 await dialog.getByText('Purchase total £20.57 → £23.00').waitFor();
 await dialog.getByRole('button',{name:'Apply correction'}).click();
 await page.getByText('Purchase correction saved.').waitFor();
 assert.equal(await page.evaluate(()=>calls.find(x=>x.action==='purchaseCorrection').body.preview),'fixture-preview');

 await page.goto(origin+'/fixture/quarter?section=packaging');
 await page.getByRole('link',{name:'Inspect or manage packaging'}).waitFor();
 await page.getByRole('link',{name:'Receipt history',exact:true}).waitFor();
 await page.getByText('14 × 10 × 1 mm').waitFor();
 await page.getByText('Register a packaging SKU',{exact:true}).click();
 await page.getByLabel('Inner length (mm)').waitFor();
 assert.deepEqual(errors,[]);
 console.log('Desktop and mobile Marketplace, purchase correction preview and QUARTERMASTER packaging browser fixtures passed.');
}finally{
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
