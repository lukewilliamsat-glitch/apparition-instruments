import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {database,history,finance,id,batch} from './database.mjs';

const root=resolve(process.argv[2]);
const {lesPaulKitAssembly:kit}=await import(pathToFileURL(resolve(root,'admin/assemblies.mjs')));
const {kitDefinition:definition,...assembly}=kit;
const kitRow={assembly_id:kit.id,slug:definition.family,family:definition.family,base_price:definition.basePrice,
 show_on_wiring_kits:definition.showOnWiringKits,builder_enabled:definition.builderEnabled,defaults:definition.defaults,
 builder_options:definition.builderOptions,component_resolvers:definition.componentResolvers};
const fixture=await database();
const stamp=new Date().toISOString();
const uid='22222222-2222-4222-8222-222222222222';
const provider='https://acdxpxvksvdwfajntzfx.supabase.co';
const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({iss:provider+'/auth/v1',sub:uid,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';
const calls=[];
const errors=[];
const sql=async(query,...args)=>(await fixture.query(query,args)).rows;
const value=async(query,...args)=>(await sql(query,...args))[0].value;
const type={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.svg':'image/svg+xml',
 '.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.json':'application/json','.jpg':'image/jpeg'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 const name=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
 try{
  if(!name.startsWith(root+'/'))throw Error('Out of fixture workspace');
  const bytes=await readFile(name);
  res.writeHead(200,{'Content-Type':type[extname(name)]??'application/octet-stream'}).end(bytes);
 }catch(error){
  if(u.pathname!=='/favicon.ico')errors.push('Asset '+u.pathname+' '+error.code);
  res.writeHead(404).end();
 }
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const ctx=await browser.newContext({viewport:{width:1350,height:950}});
const page=await ctx.newPage();
page.setDefaultTimeout(10000);
const formatOrder=row=>({...row,created_at:stamp,updated_at:stamp,subtotal_pence:1000,delivery_pence:200,total_pence:1200,
 customer:{name:'Isolated buyer'},delivery:{country:'UK'},status_history:[],confirmation_email_status:'legacy',
 items:[{type:'component',productId:'CAP',quantity:1,unitPrice:1000,lineTotal:1000,name:'Capacitor',
 snapshot:{componentId:'CAP',name:'Capacitor',sku:'CAP'}}]});
async function packing(order){
 const revisions=await sql('select * from quartermaster84w.revision where order_id=$1',order);
 const picked=await sql('select * from quartermaster79.pick_progress where order_id=$1',order);
 const actualPack=(await sql('select * from quartermaster79.packing where order_id=$1',order))[0];
 const state=actualPack?.state??'none';
 const orderRow=(await sql('select * from public.orders where id=$1',order))[0];
 return {schema:1,mode:'workshop',order:{reference:orderRow.reference,state, generation:revisions[0]?.generation??0,
  revision:revisions[0]?.revision??0,canPick:state==='reserved',canRelease:state==='reserved',canReserve:state==='none',
  canReceive:false,canRecordPostage:false,picks:[{id:'CAP',title:'Capacitor',quantity:1,picked:picked[0]?.picked??0}],
  materials:(await sql('select * from quartermaster79.material')).map(m=>({sku:m.sku,title:m.title,available:m.quantity,outerMm:m.outer_mm,tareGrams:m.tare_grams})),
  batches:state==='reserved'?(await sql('select id,remaining from quartermaster79.purchase where sku=$1 and remaining>0',actualPack.sku)):[],
  cost:{material:actualPack?.actual_material_minor??null,estimate:null,actual:null},
  reservedPackaging:{outerMm:[200,120,12],tareGrams:5},parcel:actualPack?.measured_mm?
   {mm:actualPack.measured_mm,grams:actualPack.measured_grams,format:actualPack.postal_class,tracking:actualPack.tracking}:null}};
}
await ctx.route('**/*',async route=>{
 const request=route.request(),url=new URL(request.url());
 if(url.origin===origin)return route.continue();
 if(url.origin==='https://fonts.googleapis.com')return route.fulfill({status:200,body:'',contentType:'text/css'});
 if(url.origin!==provider){errors.push('Unexpected network origin '+url.origin);return route.abort();}
 const path=url.pathname.split('/').pop(),body=request.postDataJSON()??{};
 const json=(response,status=200)=>route.fulfill({status,json:response,headers:{'Access-Control-Allow-Origin':'*'}});
 calls.push(path);
 try{
  if(path==='token')return json({access_token:token,refresh_token:'fixture-refresh',expires_in:3600});
  if(path==='user')return json({id:uid});
  if(path==='admin_members')return json([{user_id:uid}]);
  if(path==='orders')return json((await sql('select * from public.orders order by reference')).map(formatOrder));
  if(path==='assemblies')return json([assembly]);
  if(path==='kit_definitions')return json([kitRow]);
  if(path==='kit_definition_internal')return json([{assembly_id:kit.id,metadata:definition.metadata}]);
  if(path==='catalogue_wiring_kits')return json([{...assembly,...kitRow}]);
  if(path==='kit_permitted_components')return json(definition.permittedComponentIds.map(component_id=>({assembly_id:kit.id,component_id})));
  if(['components','inventory','component_internal','assembly_bom','order_email_deliveries','get_customer_aftercare','overseer_order_date_history','overseer_aftercare_history'].includes(path))return json([]);
  if(path==='marketplace116'){
   if(body.action==='overview')return json({connected:true,seller:'fixture-shop',catalogue:[],mappings:[],activity:[]});
   if(body.action==='syncActive')return json({active:null});
   if(body.action==='syncList')return json({rows:await sql("select id,reference,external_reference,order_date,status from public.orders where sales_channel='EBAY'"),total:6,next:null});
  }
  if(path==='quartermaster116b_history')return json(await history(fixture,body.p_action,body.p_data));
  if(path==='quartermaster84d_access')return json(await value('select public.quartermaster84d_access() value'));
  if(path==='quartermaster84w_workspace')return json(await packing(url.searchParams.get('p_order')));
  if(path==='quartermaster84w_pack')return json(await value('select public.quartermaster84w_pack($1,$2,$3,$4,$5) value',
   body.p_order,body.p_request,body.p_generation,body.p_revision,body.p_action));
  if(path==='command63_financial_read')return json({version:1,orderId:body.p_order_id,orderBasisHash:'a'.repeat(64),
   revision:0,document:null,orderBasisMatches:true,history:[]});
  if(path==='command63_financial_evidence')return json(await finance(fixture,body.p_order_id));
  if(path==='command63_financial_batch')return json({version:1,records:[],requested:body.p_order_ids.length,returned:0,complete:true,truncated:false});
  throw Error('Unsupported fixture endpoint '+path+' '+JSON.stringify(body).slice(0,100));
 }catch(error){errors.push(error.message);return json({message:'Isolated fixture failed'},500);}
});
page.on('console',message=>{if(message.type()==="error")errors.push("Console "+message.text());});
page.on('pageerror',error=>errors.push('Browser exception '+error.message));
page.on('requestfailed',request=>{if(!request.failure()?.errorText?.includes('ERR_ABORTED'))errors.push('Failed request '+request.url());});
page.on('response',response=>{if(response.status()>=400&&!response.url().endsWith('favicon.ico'))errors.push('HTTP '+response.status()+' '+response.url());});

const qm=(order)=>origin+'/admin/quartermaster/'+(order?'?order='+id(order):'?section=historical');
const waitText=(text)=>page.getByText(text,{exact:false}).first().waitFor();
const configure=async({stock,reason})=>{
 await page.getByLabel('Packaging material').selectOption('ENVELOPE');
 await page.getByLabel('Stock treatment').selectOption(stock);
 if(stock==='adjust')await page.getByLabel('Purchase batch').selectOption(batch);
 await page.getByLabel('Supporting evidence or reason for the estimate').fill(reason);
 await page.getByRole('button',{name:'Preview assignment'}).click();
 await waitText('Review historical assignment');
};
try{
 await page.goto(origin+'/admin/marketplace/#sync-existing-orders');
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
 await page.getByLabel('Password',{exact:true}).fill('isolated-only');
 await page.getByRole('button',{name:'Sign In',exact:true}).click();
 await page.getByRole('link',{name:'FIXTURE-1',exact:true}).click();
 await page.getByRole('link',{name:'Review workshop packing'}).click();
 await waitText('Historical packing review for FIXTURE-1');
 await configure({stock:'adjust',reason:'Physical count confirms one unaccounted historical envelope'});
 await waitText('stock change -1');
 await page.getByRole('button',{name:'Apply historical assignment'}).click();
 await waitText('Saved historical evidence');
 await page.getByRole('link',{name:'Back to this order'}).click();
 await waitText('estimated historical packaging');
 await waitText('£0.10');
 await page.setViewportSize({width:390,height:844});
 await page.goto(qm());
 await page.getByLabel('Search',{exact:true}).fill('Capacitor');
 await page.getByRole('button',{name:'Filter',exact:true}).click();
 await page.getByRole('checkbox',{name:'Select FIXTURE-3',exact:true}).check();
 await page.getByRole('checkbox',{name:'Select FIXTURE-4',exact:true}).check();
 await page.getByRole('checkbox',{name:'Select FIXTURE-9',exact:true}).check();
 await configure({stock:'adjust',reason:'Physical count confirms two unaccounted historical envelopes'});
 await waitText('protected financial evidence');
 await waitText('stock change -2');
 await page.getByRole('button',{name:'Apply historical assignment'}).click();
 await waitText('Historical evidence saved for 2 orders');
 assert.equal((await sql("select count(*)::int n from quartermaster79.movement where kind='historical_adjustment'"))[0].n,3);
 await page.goto(qm(3));await waitText('Saved historical evidence');
 await page.reload();await waitText('Saved historical evidence');
 await page.goto(qm(2));await waitText('Historical packing review for FIXTURE-2');
 await page.goto(qm(11));await waitText('Verified packing record for FIXTURE-11');
 await page.goto(qm(8));await waitText('Packing evidence');
 for(const n of [5,6,7]){
  await page.goto(qm(n));
  await page.getByLabel('Packaging material').selectOption('ENVELOPE');
  await page.getByRole('button',{name:'Reserve packaging'}).click();
  await page.getByLabel('Capacitor · 1 required').fill('1');
  await page.getByRole('button',{name:'Save picked count'}).click();
  await page.getByLabel('Measured packed weight (g)').fill('25');
  await page.getByLabel('Postal format').selectOption('large-letter');
  await page.getByRole('button',{name:'Record completed pack'}).click();
  await waitText('Packaging used · £0.10');
  await page.getByRole('link',{name:'Back to this order'}).click();
  await waitText('consumed packaging batch');
  await page.getByRole('button',{name:/Advance to/}).waitFor();
 }
 assert.equal((await sql("select count(*)::int n from quartermaster79.movement where kind='packed'"))[0].n,3);
 assert.equal((await sql("select count(*)::int n from public.orders where status='completed'"))[0].n,8);
 assert.ok(calls.includes('command63_financial_evidence'));
 assert.deepEqual(errors,[]);
 console.log('Browser passed: real Marketplace → Orders / ECLIPSE → QUARTERMASTER and back; three-channel packing, historical bulk preview, exceptions, stock and mobile.');
}catch(error){
 console.error('Isolated browser at',page.url(),errors,calls,await page.locator('.admin-access-gate').textContent().catch(()=>''),await page.locator('main').last().innerText().catch(()=>''));
 throw error;
}finally{
 await browser.close();
 await new Promise(done=>server.close(done));
 await fixture.close();
}
