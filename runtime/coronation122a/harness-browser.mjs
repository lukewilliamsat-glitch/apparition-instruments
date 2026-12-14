import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root=resolve(process.argv[2]);
const load=path=>import(pathToFileURL(resolve(root,path)));
const {initialComponents}=await load('admin/data.mjs');
const {lesPaulKitAssembly:kit}=await load('admin/assemblies.mjs');
const definition=kit.kitDefinition;
const kitRow={...kit,assembly_id:kit.id,family:definition.family,slug:definition.family,base_price:definition.basePrice,
 show_on_wiring_kits:true,builder_enabled:true,defaults:definition.defaults,builder_options:definition.builderOptions,
 component_resolvers:definition.componentResolvers};
const products=initialComponents().map(p=>({id:p.id,sku:p.sku,manufacturer:p.manufacturer,name:p.name,category:p.category,
 description:p.description,specs:p.specs,product_content:{},individually:true,in_kits:true,stock:20,sale_price:p.salePrice||500,
 kit_price:p.kitPrice??200,kit_price_quantity:1,image:null}));
const errors=[];let checkout;
const types={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 const target=resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));
 try{assert(target.startsWith(root+'/'));res.writeHead(200,{'Content-Type':types[extname(target)]||'application/octet-stream'}).end(await readFile(target));}
 catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port, provider='https://acdxpxvksvdwfajntzfx.supabase.co';
let browser;
try{
 browser=await chromium.launch({headless:true,...process.env.CHROME_FIXTURE?{executablePath:process.env.CHROME_FIXTURE}:{}});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(8500);
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===origin)return route.continue();
  if(url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com')return route.fulfill({status:200,body:'',contentType:'text/css'});
  if(url.hostname==='apparitioninstruments.co.uk'&&url.pathname.endsWith('.png'))
   return route.fulfill({status:200,body:await readFile(resolve(root,'.'+url.pathname)),contentType:'image/png'});
  const json=v=>route.fulfill({status:200,json:v,headers:{'Access-Control-Allow-Origin':'*'}});
  if(url.hostname==='checkout.stripe.com'){
   assert.equal(url.pathname,'/fixture-122a');return route.fulfill({status:200,body:'Isolated payment handoff'});
  }
  if(url.origin===provider){
   const path=url.pathname.split('/').pop();
   if(path==='create-checkout'){
    checkout=req.postDataJSON();
    const merchandise=checkout.items.reduce((n,line)=>n+line.quantity*(line.product==='component'
     ?products.find(x=>x.sku===line.sku).sale_price:line.record.pricing.total),0);
    return json({url:'https://checkout.stripe.com/fixture-122a',reference:'AI-990122',totalPence:merchandise+399});
   }
   if(path==='overseer_delivery_options')return json([{id:'standard',price:399,name:'UK Delivery',description:'Standard dispatch'}]);
   if(path==='catalogue_components')return json(products);
   if(path==='catalogue_wiring_kits')return json([kitRow]);
   if(path==='kit_permitted_components')return json(definition.permittedComponentIds.map(component_id=>({assembly_id:kit.id,component_id})));
   if(path==='get_site_operations')return json({store:{state:'OPEN',desired_state:'OPEN'},server_time:new Date().toISOString()});
   if(['catalogue_options','public_commercial_destinations','public_news','catalogue_component_marketplaces','specimen113_public_components','specimen115b_public'].includes(path))return json([]);
  }
  errors.push(url.origin+url.pathname);return route.abort();
 });
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errors.push('HTTP '+r.status()+' '+r.url());});
 await page.goto(origin+'/les-paul-kits/');
 await page.getByText('Compare harness configurations',{exact:true}).click();
 await page.getByRole('button',{name:'Save current configuration as reference'}).click();
 const table=page.getByRole('table',{name:'Les Paul harness comparison'});
 const wiring=table.getByRole('row').filter({has:page.getByRole('rowheader',{name:'Wiring',exact:true})});
 await wiring.waitFor();
 const prior=await wiring.locator('td').first().textContent();
 const next=prior.includes('Modern')?'50s':'modern';
 const choice=page.locator('#kit-options [name="wiring"][value="'+next+'"]');
 await choice.check({force:true});
 assert.equal(await wiring.locator('td').first().textContent(),prior);
 assert.notEqual(await wiring.locator('td').last().textContent(),prior);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.getByText('Shop parts in this configuration',{exact:true}).click();
 const part=page.locator('.harness-comparison ul a').first();
 assert.match(await part.getAttribute('href'),/^\/products\/\?id=/);
 await page.locator('#add-to-basket').click();
 const savedKit=JSON.parse(await page.evaluate(()=>localStorage.getItem('apparition.basket.v1'))).items[0];
 assert.equal(savedKit.product,'les-paul');
 assert(savedKit.record.stockRequirements.length>0);
 await page.goto(origin+await part.getAttribute('href'));
 await page.getByLabel('Quantity').fill('2');
 await page.getByRole('button',{name:'Add to basket'}).click();
 await page.getByRole('link',{name:'View basket'}).click();
 await page.getByRole('link',{name:'Review checkout'}).click();
 await page.getByRole('button',{name:'Proceed to Secure Checkout'}).click();
 await page.getByText('Isolated payment handoff').waitFor();
 assert.equal(checkout.items.length,2);
 assert.equal(checkout.items.find(i=>i.product==='component').quantity,2);
 assert.deepEqual(checkout.items.find(i=>i.product==='les-paul').record.stockRequirements,savedKit.record.stockRequirements);
 assert.deepEqual(errors,[]);
 console.log('Configured Les Paul kit and ordinary part reached one checkout request with the preserved kit BOM.');
}catch(error){console.error(errors);throw error;}
finally{await browser?.close();await new Promise(done=>server.close(done));}
