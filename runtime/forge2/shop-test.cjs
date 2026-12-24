// Run from the extracted release with ./static. All requests are intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const origin = 'https://shop.invalid', base = path.resolve('static');
const out = path.resolve('qa-shop');
fs.mkdirSync(out, { recursive:true });
const item = (id, name, manufacturer, category, specs, sale_price, stock=5, product_content={}) => ({
  id, name, sku:'AI-'+id.toUpperCase(), manufacturer, category, specs, sale_price, stock, product_content,
  individually:true, in_kits:false, description:'', image_identity:null
});
const rows = [
  item('cde-022','225P Orange Drop · 0.022µF','CDE','capacitors',{Value:'0.022µF',Voltage:'200V',Series:'225P',Tolerance:'5%',Reference:'CDE225P200V'},399),
  item('sbe-600','715P Orange Drop · 22nF','Sprague','capacitors',{Value:'22nF',Voltage:'600V',Series:'715P',Tolerance:'5%'},529,0),
  item('cde-047','225P Orange Drop · 0.047µF','CDE','capacitors',{Value:'0.047μF',Voltage:'200V',Series:'225P'},449),
  item('pot-short-cts-a','CTS 500k audio pot','CTS','potentiometers',{Resistance:'500kΩ',Shaft:'Short',Taper:'A / Audio'},620),
  item('pot-short-alpha-a','Alpha 250k audio pot','Alpha','potentiometers',{Resistance:'250kΩ',Shaft:'Short',Taper:'A / Audio'},430),
  item('pot-long-alpha-b','Alpha long shaft pot','Alpha','potentiometers',{Resistance:'500kΩ',Shaft:'Long',Taper:'B / Linear'},499),
  item('bleed-duncan','Parallel treble bleed','Apparition','treble-bleeds',{Topology:'Capacitor + resistor in parallel',Capacitor:'1nF',Resistor:'150kΩ'},525),
  item('bleed-prs','180pF treble bleed','Apparition','treble-bleeds',{Topology:'Capacitor only',Capacitor:'180pF'},359),
  item('bleed-cap','1nF treble bleed','Apparition','treble-bleeds',{Topology:'Capacitor only',Capacitor:'1000pF'},369),
  item('bleed-premium','Series RC treble bleed','Apparition','treble-bleeds',{Topology:'Series RC',Capacitor:'1nF',Resistor:'150kΩ'},475),
  item('untagged','Custom network','Apparition','treble-bleeds',{Capacitor:'1nF',Resistor:'150kΩ'},295)
];
async function verifyValues(){
  const {electricalValue,searchPredicate,linkedValue,modelURL}=await import(pathToFileURL(path.join(base,'components/value-guide.mjs')));
  const lookup=(search)=>linkedValue(new URL('/components/?'+search,origin));
  for(const item of rows){
    const part=electricalValue(item);
    if(!part){assert(['bleed-premium','untagged'].includes(item.id));continue;}
    const link=lookup('category='+item.category+'&'+part.id);
    assert.deepEqual(link,part);
    const url=new URL(modelURL(part),origin);
    assert.equal(url.pathname,'/circuit-forge/');
    assert.equal(url.searchParams.get('mode'),'signal');
    const state=JSON.parse(url.searchParams.get('sf'));
    assert.equal(state.configuration.position,'neck');
    if(part.key==='nf')assert.equal(Number(state.configuration.neckCap)*1000,part.value);
    if(part.key==='kohm')assert.equal(state.responseAssumptions.channels.neck.volumePot,part.value);
    if(part.key==='network')assert.equal(state.configuration.bleed,part.value);
  }
  const matches=q=>rows.filter(searchPredicate(q)).map(p=>p.id);
  for(const q of ['22 nF','.022uf','0.022μF','0.022µF','22000pF'])
    assert.deepEqual(matches(q),['cde-022','sbe-600']);
  for(const q of ['500 kΩ','0.5 MΩ','500000 ohms','500k'])
    assert.deepEqual(matches(q),['pot-short-cts-a','pot-long-alpha-b']);
  assert.deepEqual(matches('223j'),['cde-022','sbe-600']);
  assert.deepEqual(matches('223K'),[]);
  assert.deepEqual(matches('473'),['cde-047']);
  assert.deepEqual(matches('0.5mΩ'),[]);
  assert.deepEqual(matches('AI-CDE-047'),['cde-047']);
  assert.deepEqual(matches('CDE225P200V'),['cde-022']);
  assert.equal(electricalValue({...rows[0],technicalSpecs:{capacitor:{capacitance:{value:47,unit:'nF'}}}}).value,47);
  assert.equal(electricalValue({...rows[6],specs:{...rows[6].specs,Resistor:'100kΩ'}}),null);
  assert.equal(electricalValue({...rows[6],specs:{...rows[6].specs,Resistor:'150kΩ, series'}}),null);
  assert.equal(modelURL(lookup('category=capacitors&nf=99')),null);
  for(const invalid of ['category=treble-bleeds&network=none','category=potentiometers&nf=22','category=capacitors&nf=22&nf=22',
      'category=capacitors&nf=-1','category=capacitors&nf=47&network=duncan','category=capacitors&nf=47#cde-022',
      'category=capacitors&nf=0x10','category=capacitors&nf=1e6','category=treble-bleeds&network=constructor'])
    assert.equal(lookup(invalid),null,invalid);
  console.log('PASS exact values, equivalent units, part numbers, topology, link validation and model assumptions');
}
async function check(browser,width) {
  const small=width<800, errors=[];
  // The existing commerce import also reads the kit definition on component pages.
  const {lesPaulKitAssembly:kit}=await import(pathToFileURL(path.join(base,'admin/assemblies.mjs')));
  const d=kit.kitDefinition;
  const kitTables={
    catalogue_wiring_kits:[{id:kit.id,name:kit.name,category:kit.category,sku:kit.sku,
      slug:d.family,defaults:d.defaults,base_price:d.basePrice,builder_enabled:true,
      show_on_wiring_kits:true,builder_options:d.builderOptions,component_resolvers:d.componentResolvers}],
    kit_permitted_components:d.permittedComponentIds.map(component_id=>({assembly_id:kit.id,component_id}))
  };
  const context=await browser.newContext({ viewport:{width,height:small?844:1000}, reducedMotion:'reduce',
    locale:'en-GB',isMobile:small,hasTouch:small,serviceWorkers:'block' });
  let page,stock=rows, available=true, offline=false, catalogues=0, noGuide=false;
  try {
    await context.route('**/*',route=>{
      const request=route.request(), u=new URL(request.url()), method=request.method();
      if (method==='GET' && u.origin===origin){
        if(noGuide&&u.pathname==='/components/value-guide.mjs')return route.fulfill({status:404,body:''});
        const file=path.resolve(base,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
        if(file.startsWith(base+path.sep)&&fs.statSync(file,{throwIfNoEntry:false})?.isFile())
          return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined});
      }
      if (u.hostname==='fonts.googleapis.com' && method==='GET' && request.resourceType()==='stylesheet')
        return route.fulfill({contentType:'text/css',body:''});
      if (u.hostname.endsWith('.supabase.co') && u.pathname.startsWith('/rest/v1/')) {
        const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
        if(method==='OPTIONS')return route.fulfill({status:204,headers});
        const name=u.pathname.slice(9);
        if(method==='GET'&&Object.hasOwn(kitTables,name))return route.fulfill({headers,json:kitTables[name]});
        const state=available?'OPEN':'ORDERS_PAUSED';
        const rpc={
          'rpc/get_site_operations':{store:{state,desired_state:state,pause_from:'2025-01-01T00:00:00Z'},server_time:new Date().toISOString()},
          'rpc/public_news':[], 'rpc/public_commercial_destinations':{version:2,destinations:[]},
          'rpc/coronation122b_packs':[], 'rpc/specimen115b_public':{assignments:[]}
        };
        if(method==='POST'&&Object.hasOwn(rpc,name))return route.fulfill({headers,json:rpc[name]});
        if(method==='GET'&&['catalogue_components','catalogue_options','catalogue_delivery_v2'].includes(name)){
          if(name==='catalogue_delivery_v2')catalogues++;
          if(offline)return route.fulfill({headers,status:503,json:{}});
          const filter=u.searchParams.get('id');
          const products=filter?stock.filter(p=>p.id===filter.slice(3)).map(p=>({...p,image:null})):stock;
          return route.fulfill({headers,json:name==='catalogue_options'?[]:products});
        }
      }
      errors.push(method+' '+u.origin+u.pathname);
      return route.abort('blockedbyclient');
    });
    page=await context.newPage(); page.setDefaultTimeout(12000);
    page.on('console',msg=>{if(msg.type()==='error')console.error('Shop console',msg.text().slice(0,220));});
    page.on('pageerror',e=>errors.push(e.stack||e.message));
    const at=selector=>page.locator(selector);
    const visit=async path=>{
      await page.goto(origin+path);
      await at('#main.wc:visible').waitFor();
      if(!noGuide&&stock.length)await at(path.startsWith('/products/')?'.vg-similar':'.value-guide').waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'page overflow');
    };
    const shot=async name=>{
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:path.join(out,name+'-'+width+'.png')});
    };
    const ids=()=>at('.shelf article').evaluateAll(cards=>cards.map(card=>card.id));
    const basket=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('apparition.basket.v1'))?.items||[]);
    const picker=at('.vg-select'), search=at('.tools input');
    const model=async()=>{
      const link=new URL(await at('.vg-model').getAttribute('href'),origin);
      assert.equal(link.pathname,'/circuit-forge/');
      return JSON.parse(link.searchParams.get('sf'));
    };
    const show=async selector=>{
      await at(selector).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    };
    await visit('/components/?category=capacitors&nf=22&utm_source=shop');
    assert.deepEqual(await ids(),['cde-022','sbe-600']);
    assert.equal((await model()).configuration.neckCap,'0.022');
    assert(await at('#sbe-600 [data-add]').isDisabled());
    assert.deepEqual(await basket(),[]);
    await shot('catalogue');
    await show('.value-guide');
    await shot('values');
    await at('.tools select').selectOption({index:2});
    assert.deepEqual(await ids(),['sbe-600','cde-022']);
    await picker.selectOption('nf=47');
    assert.deepEqual(await ids(),['cde-047']);
    assert.equal(new URL(page.url()).searchParams.get('utm_source'),'shop');
    assert.equal((await model()).configuration.neckCap,'0.047');
    await picker.selectOption('');
    await search.fill('223J');
    assert.equal((await model()).configuration.neckCap,'0.022');
    assert.match(await at('.vg-tip').textContent(),/223J = 22 nF ±5%/);
    await search.fill('.022 uF');
    assert.deepEqual(await ids(),['sbe-600','cde-022']);
    if(small)await at('.mobile-filter').click();
    await at('.facets label').filter({hasText:'In stock only'}).locator('input').check();
    if(small)await at('.wc-drawer>button').click();
    assert.deepEqual(await ids(),['cde-022']);
    await at('.u-clear').click();
    assert.equal((await ids()).length,rows.length);
    assert.equal(await search.inputValue(),'');
    await picker.selectOption('kohm=500');
    assert.deepEqual(await ids(),['pot-short-cts-a','pot-long-alpha-b']);
    assert.equal((await model()).responseAssumptions.channels.neck.volumePot,500);
    await at('button[data-cat="treble-bleeds"]').click();
    assert.equal(await picker.inputValue(),'');
    await picker.selectOption('network=duncan');
    assert.deepEqual(await ids(),['bleed-duncan']);
    assert.equal((await model()).configuration.bleed,'duncan');
    assert.equal(new URL(page.url()).searchParams.get('network'),'duncan');
    assert.equal(await at('.vg-guide').getAttribute('href'),'/luthier-hub/treble-bleeds/');
    assert.equal(catalogues,1,'filtering must not issue another catalogue request');
    await at('#bleed-duncan [data-add]').click();
    const order=await basket();
    assert.equal(order.length,1);assert.equal(order[0].sku,'bleed-duncan');assert.equal(order[0].quantity,1);
    await visit('/components/?category=capacitors&nf=99');
    assert.deepEqual(await ids(),[]);
    assert.equal(await at('.vg-model').count(),0);
    await at('.shelf button').click();
    assert.equal((await ids()).length,rows.length);
    await visit('/components/?category=capacitors&nf=22#pot-short-cts-a');
    assert.equal(await picker.inputValue(),'');
    assert((await ids()).includes('pot-short-cts-a'));
    await visit('/components/potentiometers/');
    await search.fill('250 kΩ');
    assert.deepEqual(await ids(),['pot-short-alpha-a']);
    await visit('/products/cde-022/');
    assert.equal((await model()).configuration.neckCap,'0.022');
    assert.equal(await at('.vg-similar').getAttribute('href'),'/components/?category=capacitors&nf=22');
    await at('.product-comparison select').selectOption('cde-047');
    assert((await at('.product-comparison tr.u-different').count())>0);
    await show('.product-learning');
    await shot('detail');
    assert.deepEqual(await basket(),order);
    available=false;
    await visit('/components/?category=treble-bleeds&network=prs');
    assert.deepEqual(await ids(),['bleed-prs']);
    await page.waitForFunction(()=>window.apparitionStoreState?.state==='ORDERS_PAUSED');
    assert(await at('[data-add]').isDisabled());
    noGuide=true;
    await visit('/components/');
    assert.equal(await at('.value-guide').count(),0);
    await search.fill('CDE225P200V');
    assert.deepEqual(await ids(),['cde-022']);
    noGuide=false;offline=true;
    await page.evaluate(async()=>{sessionStorage.clear();for(const key of await caches.keys())await caches.delete(key);});
    await page.goto(origin+'/components/?category=capacitors&nf=22');
    await at('main [role=alert]').waitFor();
    assert.equal(await at('[data-add],.value-guide').count(),0);
    assert.deepEqual(await basket(),order);
    assert.deepEqual(errors,[]);
    console.log('PASS catalogue, sort, value filters, stock, comparison, basket and outage',width);
  } catch(error){
    console.error(width,errors,'catalogue requests',catalogues);
    if(page){
      console.error('Shop failed at',page.url(),(await page.locator('body').innerText()).slice(0,900));
      await page.screenshot({path:path.join(out,'failure-'+width+'.png')});
      const startup=await page.evaluate(async()=>{
        const id=document.body.dataset.unity==='product'?'/products/app.mjs?build=asc-d06df0cf305524':'/components/components.mjs?build=completion-1';
        try{await import(id);return 'module loaded';}catch(e){return e.stack||e.message;}
      });
      console.error(startup);
    }
    throw error;
  } finally {
    await context.close();
  }
}
(async()=>{
  await verifyValues();
  if(process.argv.includes('--values-only'))return;
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||process.env.CHROME_BIN,args:['--no-sandbox']});
  try {for(const width of [1440,390])await check(browser,width);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
