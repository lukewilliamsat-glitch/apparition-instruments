const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try{
 const title='Sprague Duncan Style Orange Drop Treble Bleed Kit 1nF + 150K';
 const component={id:'bleed-premium',sku:'CAP',name:'Internal name',category:'treble-bleeds',manufacturer:'Apparition',description:'Legacy',specs:{Capacitor:'1nF',Resistor:'150kΩ',Topology:'Capacitor + resistor in parallel'},product_content:{productTitle:title,manufacturerKey:'apparition',shortDescription:'Short description',fullDescription:'**Retain your clarity.**\n\nSecond paragraph *italic*.\nNext line.\n\n## Technical specification\n\n- Capacitor\n- Resistor\n\n<img src=x onerror=alert(1)>',productSpecifications:[{label:'Manufacturer',value:'Apparition'},{label:'Tolerance',value:'10%'}]},individually:true,in_kits:false,sale_price:749,kit_price:null,kit_price_quantity:null,stock:2,image:null,image_identity:null,image_reference:null};
 const cap={...component,id:'cde-715p-600',sku:'CDE',name:'CDE 715P Capacitor',category:'capacitors',manufacturer:'Cornell Dubilier / Knowles (CDE)',specs:{Series:'715P',Value:'0.022 µF',Voltage:'600V'},product_content:{productTitle:'CDE 715P Capacitor',manufacturerKey:'cde'},image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a88sAAAAASUVORK5CYII=',image_identity:'a'.repeat(64)};
 const brands=[{option_set:'manufacturer',option_key:'apparition',label:'Apparition Instruments',aliases:['Apparition'],active:true,sort_order:1,short_label:'Apparition'},{option_set:'manufacturer',option_key:'cde',label:'Cornell Dubilier / Knowles (CDE)',aliases:[],active:true,sort_order:2,short_label:'CDE'}];
 const {lesPaulKitAssembly:assembly}=await import('../../static/admin/assemblies.mjs');const kit=assembly.kitDefinition;const kitRow={id:assembly.id,sku:assembly.sku,name:assembly.name,category:assembly.category,slug:kit.family,base_price:kit.basePrice,show_on_wiring_kits:kit.showOnWiringKits,builder_enabled:kit.builderEnabled,default_wiring_style:kit.defaults.wiring,defaults:kit.defaults,builder_options:kit.builderOptions,component_resolvers:kit.componentResolvers};
 // Add an unused disabled manufacturer and a permitted component, as found in live configuration.
 const own=structuredClone(kit),deadBrand='Unused fixture brand',deadKey='unused_fixture_brand',target=own.permittedComponentIds[0];
 own.builderOptions.find(g=>g.key==='pots').values.push({key:deadBrand,label:deadBrand,order:90,enabled:false});
 own.componentResolvers[0].mappings.push({selection:{pots:deadBrand,shaft:'short'},componentId:null});
 const allIds=[...new Set([...own.permittedComponentIds,...Object.values(own.defaults.componentIds).filter(Boolean),...own.componentResolvers.flatMap(r=>r.mappings.map(m=>m.componentId).filter(Boolean))])];
 let db={assemblies:[{...assembly,active:true}],assembly_bom:[],kit_definitions:[{assembly_id:assembly.id,family:own.family,base_price:own.basePrice,show_on_wiring_kits:true,builder_enabled:true,default_wiring_style:own.defaults.wiring,defaults:own.defaults,builder_options:own.builderOptions,component_resolvers:own.componentResolvers}],kit_definition_internal:[{assembly_id:assembly.id,metadata:own.metadata}],kit_permitted_components:own.permittedComponentIds.map(component_id=>({assembly_id:assembly.id,component_id})),components:allIds.map(id=>({...component,id,sku:id,name:'Fixture '+id,category:'capacitors',manufacturer:'Fixture',specs:{Value:'0.022 µF',Voltage:'200V'},product_content:{},in_kits:true,active:true})),inventory:allIds.map(component_id=>({component_id,quantity:0,stock_unit:'item'})),component_internal:allIds.map(component_id=>({component_id,internal_unit_cost:null})),catalogue_options:[...brands,{option_set:'manufacturer',option_key:deadKey,label:deadBrand,aliases:[],active:false,sort_order:1}]};
 const id='00000000-0000-4000-8000-000000000001',base={id:'standard',name:'UK Delivery',description:'Standard delivery',price:399,minUnits:0,minOrder:0,deliveryDays:2,dispatchDays:1},config={methods:[base],freeEnabled:true,freeThreshold:5000,overrides:[],promo:null};
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(14000);page.on('pageerror',e=>console.log('pageerror',e.message));page.on('console',m=>{if(m.type()==='error')console.log('browser',m.text().slice(0,250))});let seen=[],denied=false,metadataReads=0,bulkPhotoReads=0,scopedPhotoReads=0;
 await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),p=url.pathname,method=route.request().method();
  if(url.hostname.endsWith('.supabase.co')){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers});
   let data=[];
   if(p==='/auth/v1/user')data={id};
   else if(p.endsWith('/admin_members'))data=denied?[]:[{user_id:id}];
   else if(p.endsWith('/overseer_delivery_admin_read')){assert.equal(route.request().headers().authorization,'Bearer fixture-token');seen.push('read');data={active:config,draft:config,revision:1};}
   else if(p.endsWith('/overseer_delivery_admin_preview')){seen.push('preview');data=[base];}
   else if(p.endsWith('/overseer_delivery_cost_intelligence')){seen.push('cost');data={orders:2,postageMinor:800,shippingMinor:399,shippingOrders:2,packagingOrders:2,contributionMinor:300};}
   else if(p.endsWith('/rpc/delete_unused_component')){
     const {p_component_id:id}=route.request().postDataJSON();
     const k=db.kit_definitions[0],used=db.kit_permitted_components.some(r=>r.component_id===id)||Object.values(k.defaults.componentIds).includes(id)||k.component_resolvers.some(r=>r.mappings.some(m=>m.componentId===id));
     data=used?{deleted:false,dependencies:[{assembly:assembly.name,reason:'Permitted Component'}]}:{deleted:true};
     if(!used){db.components=db.components.filter(r=>r.id!==id);db.inventory=db.inventory.filter(r=>r.component_id!==id);db.component_internal=db.component_internal.filter(r=>r.component_id!==id);}
   }else if(p.endsWith('/rpc/delete_unused_catalogue_option')){
     const used=JSON.stringify(db.kit_definitions).includes(deadBrand);data=used?{deleted:false,dependencies:[{kind:'Kit Definition',id:assembly.id}]}:{deleted:true};if(!used)db.catalogue_options=db.catalogue_options.filter(o=>o.option_key!==deadKey);
   }else if(Object.hasOwn(db,p.split('/').at(-1))&&route.request().headers().authorization==='Bearer fixture-token'){
     const key=p.split('/').at(-1),rows=db[key],filters=[...url.searchParams].filter(([k,v])=>v.startsWith('eq.')),match=r=>filters.every(([k,v])=>String(r[k])===v.slice(3)),selected=rows.filter(match);
     if(method==='PATCH'){assert(selected.length>0);for(const r of selected)Object.assign(r,route.request().postDataJSON());data=selected;}
     else if(method==='DELETE'){db[key]=rows.filter(r=>!match(r));data=selected;}
     else if(method==='POST'){let body=route.request().postDataJSON();data=Array.isArray(body)?body:[body];db[key].push(...data);}
     else data=selected;
   }else if(p.endsWith('/catalogue_wiring_kits'))data=[kitRow];
   else if(p.endsWith('/kit_permitted_components'))data=kit.permittedComponentIds.map(component_id=>({assembly_id:assembly.id,component_id}));
   else if(p.endsWith('/catalogue_options'))data=db.catalogue_options;
   else if(p.endsWith('/catalogue_components')){const idFilter=url.searchParams.get('id');const fields=(url.searchParams.get('select')||'').split(',');if(fields.includes('image')){if(/^\/(components|products)\//.test(new URL(route.request().frame().url()).pathname)){if(!idFilter){bulkPhotoReads++;console.log('Unscoped storefront photograph',route.request().frame().url(),url.search);}else scopedPhotoReads++;}}data=[component,cap].filter(r=>!idFilter||idFilter==='eq.'+r.id);}
   else if(p.endsWith('/catalogue_delivery_v2')){metadataReads++;assert(!(url.searchParams.get('select')||'').split(',').includes('image'));await new Promise(r=>setTimeout(r,650));data=[component,cap].map(({image,...rest})=>rest);}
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
 const contrast=async selector=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{const rgb=s=>s.match(/[\d.]+/g)?.map(Number),lum=c=>c.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);const fg=rgb(getComputedStyle(n).color);let el=n,bg;while(el){bg=rgb(getComputedStyle(el).backgroundColor);if(bg&&bg[3]!==0)break;el=el.parentElement}const a=lum(fg),b=lum(bg||[242,233,216]);return {label:n.textContent.trim().slice(0,25),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};}));
 for(const width of [1440,390]){await page.setViewportSize({width,height:900});for(const item of await contrast('.checkout-preview label,.checkout-preview strong,.checkout-preview span,.checkout-preview p'))assert(item.ratio>=4.5,JSON.stringify(item));}
 await page.setViewportSize({width:1440,height:900});
 denied=true;await page.reload();await page.getByText('This account is not authorised for Admin access.').waitFor();assert(!(await page.locator('#delivery-form').isVisible()));denied=false;
 console.log('Real COMMAND gate, authenticated transport, delivery read/preview/cost and denied membership passed.');
 await page.goto('https://fixture.test/products/bleed-premium/');
 try{await page.locator('.wc .product-info h1').waitFor();}catch(e){console.log('Product startup:',await page.locator('main').innerText().catch(()=>''));const diagnostic=await page.evaluate(async()=>{try{const c=await import('/components/catalogue.mjs?build=completion-1');const a=await import('/products/app.mjs?build=completion-1');const root=document.getElementById('product-detail');if(root&&c.catalogue[0])a.renderProductDetail(root,c.catalogue[0]);return {length:c.catalogue.length,id:c.catalogue[0]?.id,root:!!root};}catch(e){return {message:e.message,stack:e.stack};}});console.log('Diagnostic',diagnostic);throw e;}
 assert.equal(await page.locator('.product-info h1').textContent(),title);
 assert((await page.locator('.facts').textContent()).includes('Apparition Instruments'));
 assert.equal(await page.locator('.formatted-description strong').first().textContent(),'Retain your clarity.');
 assert.equal(await page.locator('.formatted-description em').textContent(),'italic');
 assert.equal(await page.locator('.formatted-description li').count(),2);
 assert.equal(await page.locator('.formatted-description img').count(),0);
 for(const item of await contrast('.formatted-description p,.formatted-description strong,.formatted-description em,.formatted-description li,.formatted-description h3'))assert(item.ratio>=4.5,JSON.stringify(item));
 assert((await page.locator('.formatted-description').textContent()).includes('<img src=x'));
 await page.evaluate(async()=>{sessionStorage.clear();await Promise.all((await caches.keys()).map(k=>caches.delete(k)));});
 await page.goto('https://fixture.test/components/treble-bleeds/',{waitUntil:'commit'});
 await page.locator('.collection-pending').waitFor({state:'visible'});
 assert.equal(await page.locator('#main').isVisible(),false);

 await page.locator('.wc #bleed-premium h3').waitFor();
 assert.equal(await page.locator('#bleed-premium h3').textContent(),title);
 assert((await page.locator('#bleed-premium dl').textContent()).includes('Apparition Instruments'));
 console.log('Actual product and collection routes preserve saved title, manufacturer, paragraphs, safe formatting and contrast.');
 await page.goto('https://fixture.test/components/capacitors/');
 await page.locator('.wc #cde-715p-600 h3').waitFor();
 // UNITY replaces the schematic with a labelled workshop specimen on the live route.
 const specimen=page.locator('.plate.u-plate .u-label strong');
 await specimen.waitFor();
 assert.equal(await specimen.count(),1);
 assert.equal(await specimen.innerText(),'CDE 715P');
 await page.waitForFunction(()=>document.querySelector('.plate .u-specimen img')?.naturalWidth>0);
 assert.equal(await page.locator('.plate .u-specimen img').getAttribute('src'),'/visual/mastercraft/cap.webp');
 assert((await page.locator('#cde-715p-600 dl').textContent()).includes('Cornell Dubilier / Knowles (CDE)'));
 // Independently prove the original short-name engraving when the enhancement is unavailable.
 await page.route('**/visual/unity/*/shop.mjs',r=>r.abort(),{times:1});
 await page.reload();
 await page.locator('.wc #cde-715p-600 h3').waitFor();
 assert.equal(await page.locator('.plate.u-plate').count(),0);
 const brandText=page.locator('.plate svg text').filter({hasText:'CDE 715P'});
 assert.equal(await brandText.count(),1);
 assert((await page.locator('#cde-715p-600 dl').textContent()).includes('Cornell Dubilier / Knowles (CDE)'));
 await page.locator('#cde-715p-600').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#cde-715p-600 img')?.naturalWidth>0);
 assert(metadataReads>0);assert.equal(bulkPhotoReads,0);assert(scopedPhotoReads>0);
 console.log('Cold collection shell hides legacy markup; metadata-only catalogue and in-view scoped photograph verified.');

 await page.goto('https://fixture.test/admin/?view=assemblies');
 await page.getByRole('button',{name:'Edit '+assembly.name,exact:true}).waitFor();
 // Authenticated repositories must be identical to the ones installed by the actual Admin gate.
 const before=await page.evaluate(async ({target})=>{const repo=(await import('/admin/component-repository.mjs?build=sentinel77a-c1')).componentRepository();try{await repo.remove(target);return false}catch(e){return e.message.includes('Permitted Component')}},{target});assert(before);
 await page.getByRole('button',{name:'Edit '+assembly.name,exact:true}).click();
 await page.getByRole('button',{name:'Remove unused '+deadBrand,exact:true}).click();
 await page.locator('#kit-permitted-components label').filter({hasText:'Fixture '+target+' ·'}).locator('input').uncheck();
 const price=db.kit_definitions[0].base_price;
 await page.getByRole('button',{name:'Save assembly',exact:true}).click();
 await page.locator('#assembly-dialog').waitFor({state:'hidden'});
 assert.equal(db.kit_definitions[0].base_price,price);
 assert.equal(db.assemblies[0].active,true);
 assert(!JSON.stringify(db.kit_definitions[0]).includes(deadBrand));
 assert(!db.kit_permitted_components.some(r=>r.component_id===target));
 assert(!Object.values(db.kit_definitions[0].defaults.componentIds).includes(target));
 assert(!db.kit_definitions[0].component_resolvers.some(r=>r.mappings.some(m=>m.componentId===target)));
 const saved=await page.evaluate(async ({target,deadKey})=>{const c=(await import('/admin/component-repository.mjs?build=sentinel77a-c1')).componentRepository(),m=(await import('/backend/catalogue-options.mjs?build=completion-1')).currentAdminOptionRepository();await c.remove(target);await m.remove('manufacturer',deadKey);return !(await c.list()).some(x=>x.id===target)&&!(await m.list()).some(x=>x.option_key===deadKey)},{target,deadKey});assert(saved);
 console.log('Actual Admin gate + Assembly editor: dependency blocked, explicit removal and readback, stock and prices preserved, unused component and manufacturer deletion via real authenticated repositories.');
 await page.goto('https://fixture.test/admin/catalogue-settings/');
 const short=page.getByRole('textbox',{name:'Short display name for cde'});
 await short.waitFor();
 assert.equal(await short.inputValue(),'CDE');
 await short.fill('A Very Long Fixture Manufacturer Display');
 await page.locator('tr[data-option-key="cde"]').getByRole('button',{name:'Save names'}).click();
 await page.waitForFunction(()=>document.getElementById('option-status').textContent.includes('Label saved'));
 assert.equal(db.catalogue_options.find(o=>o.option_key==='cde').label,'Cornell Dubilier / Knowles (CDE)');
 assert.equal(db.catalogue_options.find(o=>o.option_key==='cde').short_label,'A Very Long Fixture Manufacturer Display');
 await page.reload();await short.waitFor();assert.equal(await short.inputValue(),'A Very Long Fixture Manufacturer Display');
 await page.goto('https://fixture.test/products/cde-715p-600/');
 await page.locator('.wc .product-info h1').waitFor();
 const fit=page.locator('svg text').filter({hasText:'A Very Long Fixture Manufacturer Display'}).first();await fit.waitFor();
 assert.equal(await fit.getAttribute('textLength'),'126');
 assert((await page.locator('.facts').textContent()).includes('Cornell Dubilier / Knowles (CDE)'));
 console.log('Authenticated manufacturer short name saves, reloads, fits the drawing; full label and identity preserved.');

}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
