import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const site=resolve(process.argv[2]);
const browser=await chromium.launch();
try{
 for(const width of [1360,390]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://fixture.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/admin/admin.css"><link rel="stylesheet" href="/admin/nocturne.css"><link rel="stylesheet" href="/admin/orders/finance-workspace.css"><body class="admin-page admin-authorized"><main class="admin-main"></main>'});
   try{await route.fulfill({contentType:extname(url.pathname)==='.mjs'?'text/javascript':'text/css',body:await readFile(site+url.pathname)});}
   catch{await route.fulfill({status:404,body:''});}
  });
  await page.goto('https://fixture.test/');
  await page.evaluate(async()=>{
   const {mountFinancialOrder}=await import('/admin/orders/financial-order.mjs');
   const {createFinancialRepository}=await import('/admin/orders/financial-record.mjs');
   const id='11111111-1111-4111-8111-111111111144',hash='a'.repeat(64);
   const order={id,reference:'FIXTURE-44',channel:'EBAY',paymentStatus:'paid',createdAt:'2026-12-01T11:00:00Z',pricing:{total:1000,delivery:100},items:[{productId:'cap',name:'Cap',type:'component',quantity:1,unitPrice:900}]};
   let revision=0,saved=null;
   const expected={version:1,orderId:id,orderBasisHash:hash,acquisition:[],weighted:[{line_index:0,component_id:'cap',quantity:1,unit_micro:480000}],estimate:[],packaging:{minor:10,state:'confirmed',source:'QUARTERMASTER packing fixture'},shipping:null};
   const client=createFinancialRepository({auth:{accessToken:async()=> 'fixture-token'},request:async(url,options)=>{
    if(!url.endsWith('/rpc/command63_financial_evidence')||options.method!=='POST')throw Error('Unexpected evidence transport');
    return new Response(JSON.stringify(expected),{headers:{'Content-Type':'application/json'}});
   }});
   const repository={read:async()=>({record:{version:1,revision,document:saved,orderId:id,orderBasisHash:hash,orderBasisMatches:true,history:[]},bytes:0}),
     evidence:client.evidence,
     save:async p=>{saved=p.document;revision++;return {bytes:0,receipt:{outcome:'committed',orderId:id,requestId:p.requestId,revision,orderBasisHash:hash,document:saved}}},dispose(){}};
   window.fixture=mountFinancialOrder({root:document.querySelector('main'),order,repository});
  });
  await page.getByRole('heading',{name:'Order profitability'}).waitFor();
  await page.waitForFunction(()=>window.fixture.session.snapshot().draft.costs.packaging.minor===10);
  assert(await page.getByRole('link',{name:'Review workshop packing'}).isVisible());
  assert.equal(await page.getByText('Advanced reconciliation and recorded evidence').count(),0);
  assert.equal(await page.getByLabel('Discount treatment').count(),0);
  await page.getByLabel('Transaction Fee (£GBP)',{exact:true}).fill('0.30');
  await page.getByLabel('Ad fee (£GBP)',{exact:true}).fill('0.00');
  await page.getByLabel('Discount (£GBP)',{exact:true}).fill('1.00');
  await page.getByLabel('Actual postage (£GBP)',{exact:true}).fill('0.91');
  const draft=await page.evaluate(()=>window.fixture.session.snapshot().draft);
  assert.equal(draft.adjustments[0].minor,-100);assert.equal(draft.costs.shipping.minor,91);
  assert.equal(draft.lines[0].unitCostMicro,480000);
  await page.getByRole('button',{name:'Save financial record',exact:true}).click();
  await page.waitForFunction(()=>window.fixture.session.snapshot().record.revision===1);
  assert.deepEqual(errors,[]);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  console.log('PASS ECLIPSE focused editor and single save at '+width+'px');
  await page.close();
 }
}finally{await browser.close();}
