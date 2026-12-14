import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(process.argv[2]),errors=[],calls=[];
const {lesPaulKitAssembly:kit}=await import('file://'+root+'/admin/assemblies.mjs');
const {kitDefinition:definition,...assembly}=kit;
const kitRow={assembly_id:kit.id,slug:definition.family,family:definition.family,base_price:definition.basePrice,show_on_wiring_kits:definition.showOnWiringKits,builder_enabled:definition.builderEnabled,defaults:definition.defaults,builder_options:definition.builderOptions,component_resolvers:definition.componentResolvers};
const server=createServer(async(req,res)=>{
 const {pathname}=new URL(req.url,'http://localhost');
 const file=resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
 try{
  if(!file.startsWith(root+'/'))throw Error('Invalid fixture path');
  const body=await readFile(file);
  const type={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
  res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
const provider='https://acdxpxvksvdwfajntzfx.supabase.co';
const buyer='22222222-2222-4222-8222-222222222222';
const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({iss:provider+'/auth/v1',sub:buyer,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';
const id='11111111-1111-4111-8111-111111111111';
const {financeDraft}=await import('file://'+root+'/admin/orders/finance-ui.mjs');
const alpha='bleed-premium',cts='pot-short-cts-a',sku='bleed-premium';
const item={type:'component',productId:alpha,quantity:1,unitPrice:749,lineTotal:749,name:'Fixture Sprague Duncan Style',sku,currency:'GBP',snapshot:{componentId:alpha,sku}};
const order={id,reference:'AI-990093',order_date:'2026-12-09',created_at:'2026-12-09T09:00:00Z',updated_at:'2026-12-09T09:00:00Z',status:'completed',
 currency:'GBP',refunded_pence:0,sales_channel:'EBAY',external_reference:'12-34567-89012',customer:{name:'Isolated fixture'},delivery:{country:'UK'},status_history:[],
 items:[item],subtotal_pence:749,delivery_pence:0,total_pence:749,payment_status:'paid',paid_at:'2026-12-09T09:00:00Z'};
const evidence={version:1,orderId:id,orderBasisHash:'a'.repeat(64),acquisition:[],estimate:[{line_index:0,component_id:alpha,quantity:1,unit_micro:2549000}],packaging:{minor:10,state:'confirmed',source:'QUARTERMASTER packing fixture'}};
const doc=financeDraft({id,channel:'EBAY',items:[item],pricing:{delivery:0,total:749},paymentStatus:'paid'});
const reportRow={id,day:'2026-12-09',reference:order.reference,channel:'EBAY',currency:'GBP',total:749,refund:0,finance:doc,current:true,items:[item]};
const scope={revision:'a'.repeat(32),orders:1,outlays:0};
const stocks=[{component_id:alpha,name:'Fixture Sprague',sku,stock_unit:'item',physical:2,available:2,revision:1,known_units:2,covered:2,known_value_minor:510,incoming:0,reserved:0,allocated:0,quality_held:0},{component_id:'bleed-duncan',name:'Fixture Duncan',sku:'bleed-duncan',stock_unit:'item',physical:71,available:71,revision:null,known_units:null,covered:null,incoming:0,reserved:0,allocated:0,quality_held:0}];
const catalogue=[
 {id:alpha,sku,manufacturer:'Alpha',name:'Fixture Alpha Mini',category:'potentiometers',stock:12,sale_price:303,specs:{Tolerance:'20%'},product_content:{}},
 {id:cts,sku:'AI-POT-CTS-A500K-S01',manufacturer:'CTS',name:'Fixture CTS',category:'potentiometers',stock:0,sale_price:549,specs:{Shaft:'Short'},product_content:{}}
].map(row=>({...row,individually:true,active:true,image:null,image_identity:null,description:''}));

let browser;
try{
 browser=await chromium.launch({headless:true,...process.env.CHROME_FIXTURE?{executablePath:process.env.CHROME_FIXTURE}:{}});
 const ctx=await browser.newContext({viewport:{width:1280,height:880}});
 await ctx.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin)return route.continue();
  const path=url.pathname.split('/').pop();
  const json=(value,status=200)=>route.fulfill({status,json:value,headers:{'Access-Control-Allow-Origin':'*'}});
  if(url.origin==='https://fonts.googleapis.com'||url.origin==='https://fonts.gstatic.com')return route.fulfill({status:200,body:'',contentType:'text/css'});
  if(url.origin==='https://apparitioninstruments.co.uk'&&/.png$/.test(url.pathname))return route.fulfill({status:200,body:await readFile(resolve(root,'.'+url.pathname))});
  if(url.origin!==provider){errors.push('Unexpected origin '+url.origin+url.pathname);return route.abort();}
  calls.push(path);
  const input=request.postDataJSON()||{};
  if(path==='get_site_operations')return json({store:{state:'OPEN',desired_state:'OPEN'},server_time:new Date().toISOString()});
  if(['public_commercial_destinations','public_news'].includes(path))return json([]);
  if(path==='token')return json({access_token:token,refresh_token:'fixture-refresh',expires_in:3600});
  if(path==='user')return json({id:buyer});
  if(path==='admin_members')return json([{user_id:buyer}]);
  if(path==='orders')return json([order]);
  if(path==='assemblies')return json([assembly]);
  if(path==='kit_definitions')return json([kitRow]);
  if(path==='kit_definition_internal')return json([{assembly_id:kit.id,metadata:definition.metadata}]);
  if(path==='catalogue_wiring_kits')return json([{...assembly,...kitRow}]);
  if(path==='kit_permitted_components')return json(definition.permittedComponentIds.map(component_id=>({assembly_id:kit.id,component_id})));
  if(['catalogue_components','catalogue_delivery_v2'].includes(path)){
   const filter=url.searchParams.get('id')?.slice(3);return json(filter?catalogue.filter(row=>row.id===filter):catalogue);
  }
  if(path==='command63_financial_read')return json({version:1,orderId:id,orderBasisHash:'a'.repeat(64),revision:1,document:doc,orderBasisMatches:true,history:[]});
  if(path==='omniscience92-report')return json({version:1,complete:true,range:input,revision:scope.revision,orderCount:1,outlayCount:0,report:{orderCount:1,totals:[{key:'GBP',currency:'GBP',orders:1,recorded:0,estimated:0,needsReview:1,buyerPaid:749,actualRefund:0}],channels:[],products:[],trend:[]},spend:{overhead:0,business:0,director:0}});
  if(path==='omniscience92_scope')return json(scope);
  if(['omniscience74_orders','omniscience92_orders'].includes(path))return json({rows:[reportRow],next:null});
  if(['omniscience74_outlays','omniscience92_outlays'].includes(path))return json({rows:[],next:null});
  if(path==='ironclad69_read'&&input.p_view==='inventory')return json(stocks);
  if(path==='ironclad69_weighted')return json({[alpha]:{units:2,costedUnits:2,unitMicro:2549000}});
  if(path==='command63_financial_evidence')return json(evidence);
  if(path==='command63_financial_batch')return json({version:1,records:[],requested:input.p_order_ids.length,returned:0,complete:true,truncated:false});
  if(['command63_order_retention','inventory','component_internal','assembly_bom','components','kit_definitions','assemblies','order_email_deliveries','get_customer_aftercare','overseer_order_date_history','overseer_aftercare_history','catalogue_wiring_kits','catalogue_options','catalogue_component_marketplaces'].includes(path))return json([]);
  errors.push('Unexpected endpoint '+path);return json({message:'Unwired fixture endpoint'},500);
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(6500);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',response=>{if(response.status()>=400&&!response.url().endsWith('favicon.ico'))errors.push('HTTP '+response.status()+' '+response.url());});
 await page.goto(origin+'/admin/omniscience/');
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
 await page.getByLabel('Password',{exact:true}).fill('isolated-only');
 await page.getByRole('button',{name:'Sign In',exact:true}).click();
 await page.getByRole('heading',{name:'Current order evidence'}).waitFor();
 await page.getByText('1 / 1',{exact:true}).waitFor();
 await page.getByText('1 partial · 0 unknown · 0 review · 0 unavailable').waitFor();
 await page.getByText('Detailed sales and expense records',{exact:true}).click();
 await page.getByText('£2.55 · estimated',{exact:true}).waitFor();
 await page.goto(origin+'/admin/ironclad/');
 await page.getByText('Not enrolled · 71 units without costs').waitFor();
 await page.getByText('2/2 units costed').waitFor();
 await page.getByRole('button',{name:'Review acquisition evidence',exact:true}).click();
 await page.getByText('Existing stock is not enrolled in acquisition tracking.',{exact:false}).waitFor();
 await page.setViewportSize({width:390,height:844});
 await page.reload();
 await page.getByText('Not enrolled · 71 units without costs').waitFor();
 assert.equal(calls.filter(p=>p==='command63_financial_save'||p==='ironclad69_write').length,0);
 assert.deepEqual(errors,[]);
 console.log('Authenticated OMNISCIENCE current evidence and IRONCLAD coverage, mobile reload, no financial or stock writes passed.');
}catch(error){console.error(errors,calls);throw error;}
finally{await browser?.close();await new Promise(done=>server.close(done));}
