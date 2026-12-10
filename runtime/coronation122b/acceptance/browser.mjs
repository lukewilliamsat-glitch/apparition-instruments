import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root=resolve(process.argv[2]);
const {lesPaulKitAssembly:kit}=await import(pathToFileURL(resolve(root,'admin/assemblies.mjs')));
const definition=kit.kitDefinition;
const kitRow={...kit,assembly_id:kit.id,slug:definition.family,family:definition.family,base_price:definition.basePrice,
 show_on_wiring_kits:true,builder_enabled:true,defaults:definition.defaults,builder_options:definition.builderOptions,component_resolvers:definition.componentResolvers};
const provider='https://acdxpxvksvdwfajntzfx.supabase.co';
const user='22222222-2222-4222-8222-222222222222';
const token='eyJhbGciOiJub25lIn0.'+Buffer.from(JSON.stringify({iss:provider+'/auth/v1',sub:user,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';
const products=[{id:'cde-047',sku:'AI-CAP-FIXTURE-S01',name:'Fixture Capacitor',manufacturer:'Fixture',category:'capacitors',sale_price:303,kit_price:0,
 stock:20,active:true,individually:true,in_kits:true,specs:{Value:'0.047µF'},image:null}];
const rates=[{id:'standard',name:'UK Delivery',description:'Fixture delivery',price:399}];
const errors=[];let pending,created=null;
const ContentType={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const f=resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));
 try{
  if(!f.startsWith(root+'/'))throw Error('Incorrect fixture request');
  const body=await readFile(f);
  res.writeHead(200,{'Content-Type':ContentType[extname(f)]||'application/octet-stream'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
let b;
try{
 b=await chromium.launch({...process.env.CHROME_FIXTURE?{executablePath:process.env.CHROME_FIXTURE}:{}});
 const page=await b.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(9000);
 await page.addInitScript(()=>{
  if(location.pathname==='/checkout/'&&!localStorage.getItem('apparition.basket.v1'))localStorage.setItem('apparition.basket.v1',
   JSON.stringify({version:1,items:[{id:'fixture-id',product:'component',sku:'cde-047',quantity:4}]}));
 });
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin)return route.continue();
  if(url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com')return route.fulfill({status:200,body:'',contentType:'text/css'});
  if(url.hostname==='checkout.stripe.com'){assert.equal(url.pathname,'/fixture-122b');return route.fulfill({status:200,body:'Isolated payment handoff'});}
  if(url.origin===provider){
   const json=(res,status=200)=>route.fulfill({status,json:res});
   const action=url.pathname.split('/').pop();
   const input=request.postDataJSON()||{};
   if(action==='create-checkout'){
    if(input.action==='quote'){
     if(input.code&&input.code!=='FIXTURE')return json({message:'That code is unavailable for this basket.'},409);
     const discounted=input.code==='FIXTURE';
     return json({quoteId:(discounted?'b':'a').repeat(64),originalMinor:1212,subtotalMinor:discounted?970:1212,
      discountMinor:discounted?242:0,delivery:rates,lines:discounted?[{name:'Fixture Capacitor',quantity:2,unitMinor:242,lineMinor:484},
      {name:'Fixture Capacitor',quantity:2,unitMinor:243,lineMinor:486}]:[{name:'Fixture Capacitor',quantity:4,unitMinor:303,lineMinor:1212}]});
    }
    pending=input;return json({reference:'AI-990122',url:'https://checkout.stripe.com/fixture-122b',totalPence:1369});
   }
   if(action==='token')return json({access_token:token,refresh_token:'fixture-only',expires_in:3600});
   if(action==='user')return json({id:user});
   if(action==='admin_members')return json([{user_id:user}]);
   if(action==='catalogue_components')return json(products);
   if(['catalogue_wiring_kits','kit_definitions'].includes(action))return json([kitRow]);
   if(action==='assemblies')return json([kit]);
   if(action==='kit_definition_internal')return json([{assembly_id:kit.id,metadata:definition.metadata}]);
   if(action==='kit_permitted_components')return json(definition.permittedComponentIds.map(component_id=>({assembly_id:kit.id,component_id})));
   if(action==='get_site_operations')return json({store:{state:'OPEN',desired_state:'OPEN'},server_time:new Date().toISOString()});
   if(action==='coronation122b_workspace')return json(created?[created]:[]);
   if(action==='coronation122b_save_rule'){
    const r=input.p_rule;
    assert.equal(r.data.tiers[0].value,2000);
    created={...r,id:'11111111-1111-4111-8111-111111111111',revision:(created?.revision||0)+1,starts_at:r.startsAt,ends_at:r.endsAt};
    return json(created);
   }
   if(action==='coronation122b_admin_preview')return json({originalMinor:1212,subtotalMinor:970,discountMinor:242});
   if(['inventory','component_internal','assembly_bom','components','public_commercial_destinations','public_news','commercial_destinations','site_operations_audit','site_operations','news_posts','overseer_delivery_admin_read'].includes(action))return json([]);
   errors.push('Unexpected provider endpoint '+action);return json({},500);
  }
  errors.push('Unexpected origin '+url.origin);return route.abort();
 });
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/checkout/');
 await page.getByText('£16.11',{exact:true}).waitFor();
 await page.getByLabel('Promotional code').fill('FIXTURE');
 await page.getByRole('button',{name:'Apply code'}).click();
 await page.getByText('£13.69',{exact:true}).waitFor();
 await page.getByText('£2.42',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Proceed to Secure Checkout'}).click();
 await page.getByText('Isolated payment handoff').waitFor();
 assert.equal(pending.expectedDeliveryPence,399);assert.equal(pending.quoteId,'b'.repeat(64));assert.equal(pending.code,'FIXTURE');
 await page.goto(origin+'/admin/site-operations/#commerce-offers');
 await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
 await page.getByLabel('Password',{exact:true}).fill('fixture-only');
 await page.getByRole('button',{name:'Sign In',exact:true}).click();
 const studio=page.locator('#commerce-offers');
 await studio.getByLabel('Name',{exact:true}).fill('Fixture tier');
 await studio.locator('select[name=products]').selectOption('cde-047');
 await studio.getByLabel('Quantity tiers',{exact:false}).fill('4, percent, 20');
 await studio.getByRole('button',{name:'Save changes',exact:true}).click();
 await studio.getByText('Saved Fixture tier as draft.').waitFor();
 await studio.getByRole('button',{name:'Preview',exact:true}).click();
 await studio.getByText('Before £12.12 · saving £2.42 · merchandise £9.70.').waitFor();
 await studio.getByRole('button',{name:'Activate',exact:true}).click();
 await studio.getByText('Saved Fixture tier as active.').waitFor();
 await studio.getByRole('button',{name:'Deactivate',exact:true}).click();
 await studio.getByText('Saved Fixture tier as paused.').waitFor();
 assert.equal(created.state,'paused');assert.deepEqual(errors,[]);
 console.log('PASS mobile authoritative quote/checkout handoff and authenticated offer draft, preview, activation and deactivation.');
}catch(e){console.error(errors);throw e;}
finally{await b?.close();await new Promise(done=>server.close(done));}
