const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try{
 const title='Sprague Duncan Style Orange Drop Treble Bleed Kit 1nF + 150K';
 const component={id:'bleed-premium',sku:'CAP',name:'Internal name',category:'treble-bleeds',manufacturer:'Apparition',description:'Legacy',specs:{Capacitor:'1nF',Resistor:'150kΩ',Topology:'Capacitor + resistor in parallel'},product_content:{productTitle:title,manufacturerKey:'apparition',shortDescription:'Short description',fullDescription:'**Retain your clarity.**\n\nSecond paragraph *italic*.\nNext line.\n\n## Technical specification\n\n- Capacitor\n- Resistor\n\n<img src=x onerror=alert(1)>',productSpecifications:[{label:'Manufacturer',value:'Apparition'},{label:'Tolerance',value:'10%'}]},individually:true,in_kits:false,sale_price:749,kit_price:null,kit_price_quantity:null,stock:2,image:null,image_identity:null,image_reference:null};
 const {lesPaulKitAssembly:assembly}=await import('../../static/admin/assemblies.mjs');const kit=assembly.kitDefinition;const kitRow={id:assembly.id,sku:assembly.sku,name:assembly.name,category:assembly.category,slug:kit.family,base_price:kit.basePrice,show_on_wiring_kits:kit.showOnWiringKits,builder_enabled:kit.builderEnabled,default_wiring_style:kit.defaults.wiring,defaults:kit.defaults,builder_options:kit.builderOptions,component_resolvers:kit.componentResolvers};
 const id='00000000-0000-4000-8000-000000000001',base={id:'standard',name:'UK Delivery',description:'Standard delivery',price:399,minUnits:0,minOrder:0,deliveryDays:2,dispatchDays:1},config={methods:[base],freeEnabled:true,freeThreshold:5000,overrides:[],promo:null};
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(14000);page.on('pageerror',e=>console.log('pageerror',e.message));page.on('console',m=>{if(m.type()==='error')console.log('browser',m.text().slice(0,250))});let seen=[],denied=false;
 await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),p=url.pathname,method=route.request().method();
  if(url.hostname.endsWith('.supabase.co')){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   let data=[];
   if(p==='/auth/v1/user')data={id};
   else if(p.endsWith('/admin_members'))data=denied?[]:[{user_id:id}];
   else if(p.endsWith('/overseer_delivery_admin_read')){assert.equal(route.request().headers().authorization,'Bearer fixture-token');seen.push('read');data={active:config,draft:config,revision:1};}
   else if(p.endsWith('/overseer_delivery_admin_preview')){seen.push('preview');data=[base];}
   else if(p.endsWith('/overseer_delivery_cost_intelligence')){seen.push('cost');data={orders:2,postageMinor:800,shippingMinor:399,shippingOrders:2,packagingOrders:2,contributionMinor:300};}
   else if(p.endsWith('/catalogue_wiring_kits'))data=[kitRow];
   else if(p.endsWith('/kit_permitted_components'))data=kit.permittedComponentIds.map(component_id=>({assembly_id:assembly.id,component_id}));
   else if(p.endsWith('/catalogue_options'))data=[{option_set:'manufacturer',option_key:'apparition',label:'Apparition Instruments',aliases:['Apparition'],active:true,sort_order:1}];
   else if(p.endsWith('/catalogue_components'))data=[component];
   else if(p.endsWith('/catalogue_delivery_v2')){const {image,...rest}=component;data=[rest];}
   return route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)});
  }
  if(url.hostname!=='fixture.test')return route.abort();
  let loc='static'+p;if(p.endsWith('/'))loc+='index.html';return fs.existsSync(loc)&&fs.statSync(loc).isFile()?route.fulfill({path:loc,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
 });
 await page.goto('https://fixture.test/admin/delivery/');
 await page.locator('body.admin-authorized #delivery-form').waitFor({state:'visible'});
 await page.locator('#preview-options .preview-option').first().waitFor();
 await page.waitForFunction(()=>document.getElementById('collected').textContent==='£8.00');
 assert(seen.includes('read')&&seen.includes('cost')&&seen.includes('preview'));
 assert.equal(await page.locator('#standard-cost').textContent(),'£3.99');
 denied=true;await page.reload();await page.getByText('This account is not authorised for Admin access.').waitFor();assert(!(await page.locator('#delivery-form').isVisible()));denied=false;
 console.log('Real COMMAND gate, authenticated transport, delivery read/preview/cost and denied membership passed.');
 await page.goto('https://fixture.test/products/bleed-premium/');
 try{await page.locator('.wc .product-info h1').waitFor();}catch(e){console.log('Product startup:',await page.locator('main').innerText().catch(()=>''));const diagnostic=await page.evaluate(async()=>{try{const c=await import('/components/catalogue.mjs?build=fidelity-1');const a=await import('/products/app.mjs?build=fidelity-1');const root=document.getElementById('product-detail');if(root&&c.catalogue[0])a.renderProductDetail(root,c.catalogue[0]);return {length:c.catalogue.length,id:c.catalogue[0]?.id,root:!!root};}catch(e){return {message:e.message,stack:e.stack};}});console.log('Diagnostic',diagnostic);throw e;}
 assert.equal(await page.locator('.product-info h1').textContent(),title);
 assert((await page.locator('.facts').textContent()).includes('Apparition Instruments'));
 assert.equal(await page.locator('.formatted-description strong').first().textContent(),'Retain your clarity.');
 assert.equal(await page.locator('.formatted-description em').textContent(),'italic');
 assert.equal(await page.locator('.formatted-description li').count(),2);
 assert.equal(await page.locator('.formatted-description img').count(),0);
 assert((await page.locator('.formatted-description').textContent()).includes('<img src=x'));
 await page.goto('https://fixture.test/components/treble-bleeds/');
 await page.locator('.wc #bleed-premium h3').waitFor();
 assert.equal(await page.locator('#bleed-premium h3').textContent(),title);
 assert((await page.locator('#bleed-premium dl').textContent()).includes('Apparition Instruments'));
 console.log('Actual product and collection routes preserve saved title, manufacturer, paragraphs, safe formatting.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
