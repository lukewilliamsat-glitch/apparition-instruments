// Full admin entry and real repositories. Every remote request terminates in this fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const rows=['capacitors','potentiometers','treble-bleeds','resistors','switches','jacks','other'];
const specs=[{Value:'1 nF',Series:'225P',Voltage:'100V'},{Resistance:'500kΩ',Type:'Standard',Taper:'A / Audio',Shaft:'Long'},{Capacitor:'1 nF',Topology:'Parallel RC',Resistor:'150 kΩ'},{Resistance:'150000 Ω'},{Positions:'3'},{Contacts:'2'},{Specification:'Black'}];
const names=['Orange Drop · 1 nF','Vintage A500K · Long shaft','Parallel treble bleed','Dale CMF55 · 150 kΩ','Three-way toggle switch','Mono jack','Shielded wire'];
const art=fs.readdirSync('static/visual/velocity').find(v=>v.endsWith('.webp')&&v.length===69);
const user='00000000-0000-4000-8000-000000000010';
async function run(browser,width){
 const p=await browser.newPage({viewport:{width,height:900},isMobile:width<700,hasTouch:width<700}),errors=[],writes=[];
 p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)});p.setDefaultTimeout(9000);
 const components=Array.from({length:28},(_,i)=>{const n=i<12?0:(i-11)%7;
 return {id:'test-'+i,sku:'TEST-'+('000'+i).slice(-3)+'-S01',name:n?names[n]:names[0]+' · '+(i+1),category:rows[n],manufacturer:'Old brand',active:i!==1,individually:true,in_kits:true,sale_price:399,kit_price:0,kit_price_quantity:1,
 specs:{...specs[n],Reference:'PART-'+i},product_content:{manufacturerKey:i<10?'maker':'beta',shortDescription:'Workshop component'},description:'',image:null}});
 const inventory=components.map((x,i)=>({component_id:x.id,stock_unit:'item',quantity:i===2?0:12}));
 const internals=components.map(x=>({component_id:x.id,internal_unit_cost:31}));
 const option=(option_set,option_key,label)=>({option_set,option_key,label,active:true,aliases:[],sort_order:1});
 const catalogue_options=[option('manufacturer','maker','Cornell Dubilier / Knowles'),option('manufacturer','beta','Precision Electronics'),option('pot_type','standard','Standard'),option('pot_taper','audio','A / Audio'),option('pot_shaft','long','Long'),option('bleed_topology','parallel','Parallel RC'),option('bleed_topology','capacitor','Capacitor only')];
 const specimens=rows.map((category,i)=>({id:'SV-'+i,name:'Geometry '+i,category,state:'approved',permissions:'public_reuse_confirmed',representative:true}));
 const associations=[{component_id:'test-0',specimen_id:'SV-0',revision:2,exact:false}];
 let refuse=false,loadError=false,hideRead=false,block=false;
 const db={components,inventory,component_internal:internals,catalogue_options,admin_members:[{user_id:user}],catalogue_delivery_v2:[{id:'test-0',image_identity:art.split('.')[0]}],assemblies:[],assembly_bom:[],kit_definitions:[],kit_permitted_components:[],kit_definition_internal:[]};
 await p.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600})));
 await p.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),q=url.searchParams,f=path.resolve('static'+url.pathname);
  if(url.hostname==='fixture.test'&&f.startsWith(path.resolve('static')+'/'))return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.abort();
  if(!url.hostname.endsWith('.supabase.co'))return r.abort();
  const t=url.pathname.split('/').pop(),body=req.postDataJSON(),send=(json,status=200)=>r.fulfill({json,status});
  if(t==='user')return send({id:user});
  if(t==='specimen115b_read')return hideRead?send({},500):send({specimens,associations,assets:[]});
  if(t==='specimen115b_write'){
   writes.push(t);const a=body.p_data.items[0],i=associations.findIndex(x=>x.component_id===a.component_id);
   if(refuse||a.revision!==(associations[i]?.revision||0))return send({code:'40001'},409);
   if(i>=0)associations.splice(i,1);
   if(a.specimen_id)associations.push({...a,revision:a.revision+1});return send({ok:true});
  }
  if(t==='command_catalogue_review'){
   const id=body.p_component_id,c=components.find(x=>x.id===id),stock=inventory.find(x=>x.component_id===id),linked=associations.find(x=>x.component_id===id);
   const tracked=id==='test-2',protectedItem=id==='test-3';
   const links=linked?[{kind:'vault',key:linked.specimen_id,label:'SV-0 · Geometry'}]:[];
   if(tracked)links.push(...['inventory','batches','movements','movements'].map(kind=>({kind,key:id,label:'History'})));
   const blockers=protectedItem?[{kind:'order',key:'order',label:'Historical sale'}]:[];
   if(body.p_confirm){
    if(stock.quantity||protectedItem||block||body.p_confirm.version!=='v1')return send({code:'40001'},409);
    if(linked)associations.splice(associations.indexOf(linked),1);
    writes.push('delete');components.splice(components.indexOf(c),1);return send({deleted:true,componentId:id});
   }
   return send({record:{id,sku:c.sku,name:c.name,quantity:stock.quantity,stock_unit:'item',version:'v1'},links:[...links,...blockers],blockers,cleanup:{specimen:linked?.specimen_id||null,tracked}});
  }
  if(t==='components'&&loadError)return send({},503);
  if(!db[t])return send([]);
  const data=db[t].filter(x=>['id','quantity','component_id'].every(k=>!q.has(k)||String(x[k])===q.get(k).slice(3)));
  if(req.method()==='GET'){
   if(q.has('image'))return send(data.filter(x=>x.image).map(x=>({id:x.id})));
   if(t==='components'&&q.get('select')!=='image')return send(data.map(({image,...x})=>x));
   return send(data);
  }
  writes.push(t+' '+req.method());
  if(req.method()==='POST'){db[t].push(body);return send([body])}
  if(req.method()==='PATCH'){data.forEach(x=>Object.assign(x,body));return send(data)}
  return send({},400);
 });
 const $=s=>p.locator(s),tab=n=>p.getByRole('tab',{name:n,exact:true}).click(),click=s=>$(s).first().click(),row=id=>'.cc-item[data-id="'+id+'"]',open=id=>click(row(id)+' button[aria-label^="Edit "]'),save=async()=>{await click('#component-form [type=submit]');await $('#component-dialog').waitFor({state:'hidden'})};
 const fit=async()=>{const spill=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],dialog[open] .cc-work,#main,.cc-tools')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.id,n.clientWidth,n.scrollWidth]));assert.deepEqual(spill,[])};
 async function shot(label){if(process.env.REVIEW)await p.screenshot({path:'qa-'+width+'-'+label+'.png'})}
 const url='https://fixture.test/admin/index.html?view=inventory';
 try{
  await p.goto(url);await $('.cc-item').first().waitFor();await p.evaluate(()=>document.fonts.ready);await shot('list');await fit();
  const count=await $('.cc-item').evaluateAll(rr=>rr.filter(e=>e.getBoundingClientRect().bottom<=innerHeight).length);console.log(width,'visible rows at 900px:',count);
  if(width>=1280)assert(count>=10);
  assert.equal(await $('.cc-item').count(),28);assert.equal(await $('.cc-facts:visible').count(),0);
  await click(row('test-0')+' summary');await $('.cc-facts:visible').waitFor();
  await $('#category-filter').selectOption('capacitors');await $('#search').fill('PART-0');assert.equal(await $('.cc-item').count(),1);
  await $('#search').fill('');await $('select[aria-label="Manufacturer"]').selectOption('maker');assert.equal(await $('.cc-item').count(),10);
  await $('select[aria-label="Physical stock"]').selectOption('out');assert.equal(await $('.cc-item').count(),1);
  await $('select[aria-label="Visibility"]').selectOption('inactive');assert(await $('#empty').isVisible());
  await click('.cc-bar button');await $('#category-filter').selectOption('capacitors');
  await click('.cc-sort summary');await $('[aria-label="Direction 1"]').selectOption('-1');
  await click('[aria-label="Move up 3"]');await click('[aria-label="Remove level 4"]');await p.getByText('+ Sorting level',{exact:true}).click();
  await click('[aria-label="Group by manufacturer"]');await fit();await shot('sort');
  await p.reload();await $('.cc-item').first().waitFor();await $('#category-filter').selectOption('potentiometers');
  assert.equal(await $('[aria-label="Direction 1"]').inputValue(),'1');
  await $('#category-filter').selectOption('capacitors');assert.equal(await $('[aria-label="Direction 1"]').inputValue(),'-1');assert.equal(await $('[aria-label="Field 2"]').inputValue(),'cap');assert(await $('[aria-label="Group by manufacturer"]').isChecked());
  await click('.cc-sort summary');await p.getByText('Restore defaults',{exact:true}).click();await click('.cc-sort summary');
  await $('#category-filter').selectOption('');await open('test-0');await fit();await shot('general');
  assert.match(await $('.cc-sales-specs').textContent(),/225P · 1 nF · 100 V/);
  const choice=$('#cc-page-5 select'),find=$('#cc-page-5 input[type=search]');
  await tab('Digital assets');await choice.waitFor();await p.waitForFunction(()=>document.querySelector('#cc-page-5 select').value==='SV-0');
  await find.fill('unmatched');assert.equal(await choice.inputValue(),'SV-0');await fit();await shot('vault');
  await save();assert.deepEqual(writes,[]);
  await open('test-0');await tab('Digital assets');await choice.selectOption('');await save();
  assert.deepEqual(writes,['specimen115b_write']);assert.equal(associations.length,0);
  await open('test-0');await tab('Digital assets');await choice.selectOption('SV-0');await tab('Storefront');await $('#component-form [name=productTitle]').fill('New title');await tab('Specifications');
  await $('[data-spec=ValueUnit]').selectOption('pF');
  assert.match(await $('.cc-sales-specs').textContent(),/1 pF · 100 V/);
  await $('[data-spec=ValueUnit]').selectOption('nF');
  await $('[data-spec=Series]').fill('715P');await tab('General');await $('#component-form [name=name]').fill('New label');await tab('Stock & pricing');
  assert(await $('#component-form [name=stock]').isEditable()===false);await $('#component-form [name=salePrice]').fill('4.50');await tab('Media');await fit();
  await tab('Storefront');assert.equal(await $('#component-form [name=productTitle]').inputValue(),'New title');await shot('content');
  inventory[0].quantity=9;await save();assert.equal(inventory[0].quantity,9);assert.equal(components[0].specs.Series,'715P');assert.equal(components[0].sale_price,450);
  assert.equal(writes.includes('inventory PATCH'),false);assert.equal(writes.includes('component_internal POST'),false);
  await p.reload();await open('test-0');await tab('Digital assets');await p.waitForFunction(()=>document.querySelector('#cc-page-5 select').value==='SV-0');
  await choice.selectOption('');refuse=true;await click('#component-form [type=submit]');await $('#editor-error').waitFor();assert(await $('#component-dialog').isVisible());refuse=false;
  p.once('dialog',d=>d.accept());await p.keyboard.press('Escape');await $('#component-dialog').waitFor({state:'hidden'});
  const requestDelete=id=>click(row(id)+' .cc-delete');
  const cancelDelete=async()=>{await click('.cc-review .cc-actions button');await $('.cc-review').waitFor({state:'hidden'})};
  await requestDelete('test-0');await p.getByText(/9 items on hand/).waitFor();
  assert(!await $('.cc-review .destructive').isVisible());await fit();await shot('stock-block');await cancelDelete();
  inventory[3].quantity=0;await requestDelete('test-3');await p.getByText(/linked to Orders/).waitFor();
  assert(!await $('.cc-review .destructive').isVisible());await click('.cc-review summary');await $('.cc-review li').waitFor();await cancelDelete();
  associations.push({component_id:'test-2',specimen_id:'SV-0',revision:3,exact:false});
  await requestDelete('test-2');await $('.cc-review .destructive').waitFor();await fit();await shot('delete');
  assert((await $('.cc-review').boundingBox()).height<610);
  assert.match(await $('.cc-review').innerText(),/audit log/);assert.match(await $('.cc-review').innerText(),/model stays/);
  await cancelDelete();assert(!writes.includes('delete'));assert(associations.some(a=>a.component_id==='test-2'));
  await requestDelete('test-2');await click('.cc-review .destructive');await $(row('test-2')).waitFor({state:'detached'});
  assert.equal(writes.filter(w=>w==='delete').length,1);assert(specimens.some(s=>s.id==='SV-0'));
  assert(!associations.some(a=>a.component_id==='test-2'));assert(associations.some(a=>a.component_id==='test-0'));
  await p.reload();await $('.cc-item').first().waitFor();assert.equal(await $('.cc-item').count(),27);
  assert.equal(await $(row('test-2')).count(),0);
  if(width===1440){
   const active=row('test-0')+' .cc-on';p.once('dialog',d=>d.accept());await click(active);await $(row('test-0')+' .cc-off').waitFor();
   assert.equal(components[0].active,false);assert.equal(inventory[0].quantity,9);
   await open('test-1');await tab('Media');
   await $('#image-file').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8/YAAAAASUVORK5CYII=','base64')});
   await $('#image-preview').waitFor();await save();assert(components[1].image.startsWith('data:image/png'));
   await open('test-1');await tab('Media');await click('#remove-image');await save();assert.equal(components[1].image,null);
   await open('test-1');await tab('Specifications');await $('[data-spec=Voltage]').fill('');await tab('General');await $('#component-form [name=manufacturerChoice]').selectOption('beta');
   await tab('Stock & pricing');await $('#component-form [name=kitPrice]').fill('1.25');await save();
   assert.equal(components[1].kit_price,125);assert.equal(components[1].product_content.manufacturerKey,'beta');assert(!components[1].specs.Voltage);
   await open('test-1');await tab('Digital assets');await choice.selectOption('SV-0');await tab('General');await $('#component-form [name=name]').fill('Retry test');refuse=true;
   await click('#component-form [type=submit]');await $('#editor-error').waitFor();assert.match(await $('#editor-error').textContent(),/Component saved/);
   const patches=writes.filter(w=>w==='components PATCH').length;refuse=false;await save();
   assert.equal(writes.filter(w=>w==='components PATCH').length,patches);
   await click(row('test-1')+' button[aria-label^="Stock"]');await $('#stock-form [name=mode]').selectOption('adjust');
   await $('#stock-form [name=quantity]').fill('-1');await click('#stock-form [type=submit]');await $('#stock-dialog').waitFor({state:'hidden'});assert.equal(inventory[1].quantity,11);
   await $('select[aria-label="Readiness"]').selectOption('review');assert(await $('#empty').isVisible());await click('.cc-bar button');

   for(let n=1;n<=6;n++){
    const id='test-'+(n+11);await open(id);await tab('Digital assets');await choice.selectOption('SV-'+n);
    await tab('General');await $('#component-form [name=description]').fill('Category '+n);
    if(n===2)assert.match(await $('.cc-sales-specs').textContent(),/1 nF · 150 kΩ/);
    if(n===1){await tab('Specifications');await $('[data-dimension=bodyDepthMm]').fill('15.5');await $('[data-spec=Resistance]').fill('250')}
    await save();assert.equal(components.find(x=>x.id===id).description,'Category '+n);
    if(n===1){assert.equal(components.find(x=>x.id===id).product_content.physicalSpecs.potentiometer.bodyDepthMm,15.5);assert.equal(components.find(x=>x.id===id).product_content.technicalSpecs.potentiometer.resistanceKohms,250)}
    await open(id);await tab('Digital assets');await p.waitForFunction(v=>document.querySelector('#cc-page-5 select').value===v,'SV-'+n);
    await choice.selectOption('');await save();
   }
   await click('#add-component');await $('#component-form [name=sku]').fill('NEW-1');await $('#component-form [name=name]').fill('Created');await $('#component-form [name=category]').selectOption('capacitors');await $('#component-form [name=manufacturerChoice]').selectOption('maker');
   await tab('Specifications');await $('[data-spec=Value]').fill('0.022');assert.match(await $('.cc-sales-specs').textContent(),/0\.022 µF/);await tab('Digital assets');await choice.selectOption('SV-0');await save();assert.equal(components.filter(x=>x.id==='NEW-1').length,1);
   await open('NEW-1');await tab('Digital assets');await choice.selectOption('');await save();
   const deletion=async()=>{await requestDelete('NEW-1');await click('.cc-review .destructive')};
   block=true;await deletion();await p.getByText(/This component changed/).waitFor();await click('.cc-review .cc-actions button');block=false;await deletion();await $(row('NEW-1')).waitFor({state:'detached'});
   await click(row('test-0')+' button[aria-label^="Stock"]');await $('#stock-form [name=quantity]').fill('5');inventory[0].quantity=7;await click('#stock-form [type=submit]');await $('#stock-error').waitFor();assert.equal(inventory[0].quantity,7);
   await p.keyboard.press('Escape');loadError=true;await p.reload();await p.getByText('Retry loading',{exact:true}).waitFor();loadError=false;await p.getByText('Retry loading',{exact:true}).click();await $('.cc-item').first().waitFor();
   await p.goto(url.replace('inventory','assemblies'));await $('#table-head').getByText('Assembly',{exact:true}).waitFor();assert.equal(await $('.cc-tools').count(),0);
   await p.goto(url.replace('inventory','maintenance'));await $('#preview-component-export').waitFor();
  }
  assert.deepEqual(errors,[]);console.log('PASS',width);
 }catch(e){console.error(await p.evaluate(()=>document.body.innerText.slice(-900)),await $('#editor-error').textContent().catch(()=>''));await shot('error');throw e}
 finally{await p.close()}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});try{for(const w of (process.env.WIDTHS||'1440,1280,768,390,320').split(','))await run(b,Number(w))}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
