// Run from the extracted release with ./static. All requests are intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const origin = 'https://shop.invalid', base = path.resolve('static');
const {chromium}=require('playwright');
const {createHash}=require('node:crypto');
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

// Use an actual released original and derive its exact catalogue identity.
const imageFile=path.join(base,'products/cde-022/image.png');
const original='data:image/png;base64,'+fs.readFileSync(imageFile).toString('base64');
const key=createHash('sha256').update(original).digest('hex');
const preview='/visual/velocity/'+key+'.webp';
assert(fs.existsSync(path.join(base,preview)));
rows[0].image_identity=key;

async function check(browser,width,routePath,missingPreview=false) {
  const small=width<800, errors=[], product=routePath.startsWith('/products/');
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

  let page, requests=0, modules=0, catalogues=0, originals=0, previews=0,release;
  const hold=new Promise(resolve=>{release=resolve});
  try {
    await context.route('**/*',async route=>{
      const request=route.request(), u=new URL(request.url()), method=request.method();
      requests++;
      if(u.pathname.endsWith('.mjs'))modules++;
      if(method==='GET' && u.origin===origin){
        if(u.pathname===preview){
          previews++;
          if(missingPreview)return route.fulfill({status:404,body:''});
        }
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
        const state='OPEN';
        const rpc={
          'rpc/get_site_operations':{store:{state,desired_state:state,pause_from:'2025-01-01T00:00:00Z'},server_time:new Date().toISOString()},
          'rpc/public_news':[], 'rpc/public_commercial_destinations':{version:2,destinations:[]},
          'rpc/coronation122b_packs':[], 'rpc/specimen115b_public':{assignments:[]}
        };
        if(method==='POST'&&Object.hasOwn(rpc,name))return route.fulfill({headers,json:rpc[name]});
        if(method==='GET'&&['catalogue_components','catalogue_options','catalogue_delivery_v2'].includes(name)){

          if(name==='catalogue_options')return route.fulfill({headers,json:[]});
          if(name==='catalogue_delivery_v2'){catalogues++;await hold;}
          const filter=u.searchParams.get('id');
          const selection=filter?rows.filter(row=>row.id===filter.slice(3)):rows;
          if(name==='catalogue_components'&&u.searchParams.get('select')==='id,image'){
            if(selection.some(row=>row.id==='cde-022'))originals++;
            return route.fulfill({headers,json:selection.map(({id})=>({id,image:id==='cde-022'?original:null}))});
          }
          return route.fulfill({headers,json:selection});
        }
      }
      errors.push(method+' '+u.origin+u.pathname);
      return route.abort('blockedbyclient');
    });
    page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.shifts=[];
      new PerformanceObserver(list=>{
        for(const e of list.getEntries())if(!e.hadRecentInput)window.shifts.push({
          value:e.value,sources:e.sources.map(s=>s.node?.className||s.node?.nodeName||'unknown')
        });
      }).observe({type:'layout-shift',buffered:true});
    });
    const at=s=>page.locator(s);
    const metadata=page.waitForRequest(r=>r.method()==='GET'&&r.url().includes('/rest/v1/catalogue_delivery_v2?'));
    await page.goto(origin+routePath,{waitUntil:'commit'});
    await metadata;
    await at('.wc-pending').waitFor();
    await page.waitForTimeout(350);
    const shell=await page.evaluate(()=>({
      footerTop:document.querySelector('footer').getBoundingClientRect().top,
      viewport:innerHeight,scrollWidth:document.documentElement.scrollWidth,
      headingColor:getComputedStyle(document.querySelector('.wc-pending h1')).color
    }));
    assert(shell.footerTop>=shell.viewport,'Footer visible before hydration '+JSON.stringify(shell));
    assert(shell.scrollWidth<=width+1,'Loading shell overflow');
    if(!product)assert.notEqual(shell.headingColor,'rgb(36, 35, 31)','Unreadable shell heading');
    assert.equal(await at('main:visible').count(),0);
    release();
    await at('#main.wc:visible').waitFor();
    await at(product?'.vg-similar':'.value-guide').waitFor();
    assert.equal(await at('.wc-pending:visible').count(),0);
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(450);
    const shifts=await page.evaluate(()=>window.shifts);
    const movement=shifts.reduce((sum,s)=>sum+s.value,0);
    const metric={width,routePath,missingPreview,requests,modules,catalogues,previews,originals,movement:+movement.toFixed(4),shifts,shell};
    console.log('COMPONENT COLD',JSON.stringify(metric));
    assert(movement<.1,'Unstable first viewport: '+JSON.stringify(metric));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(routePath==='/products/cde-022/'){
      const ready=async selector=>page.waitForFunction(selector=>{
        const img=document.querySelector(selector);
        return img?.complete&&img.naturalWidth&&img.src.startsWith('data:image/png;base64,');
      },selector);
      assert(previews>=1);
      if(missingPreview){
        await ready('.product-visual img.product-image');
      }else{
        const image=at('.product-visual img.product-image');
        await image.evaluate(img=>img.decode());
        assert.equal(await image.getAttribute('src'),preview);
        assert.equal(originals,0,'Full photograph downloaded before zoom');
      }
      for(let i=0;i<2;i++){
        await at('.product-visual .zoom').click();
        await ready('dialog.enlarge[open] img');
        await page.keyboard.press('Escape');
        await at('dialog.enlarge').waitFor({state:'hidden'});
      }
      assert.equal(originals,1,'Repeated zoom must reuse the verified original');
      console.log('COMPONENT ZOOM',JSON.stringify({width,missingPreview,requests,modules,previews,originals}));
    }
    assert.deepEqual(errors,[]);
  }catch(e){
    console.error(routePath,width,errors.slice(0,6),{requests,catalogues,previews,originals});
    throw e;
  }finally{
    release();await context.close();
  }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME});
  try{
    for(const width of [390,1440]){
      for(const route of ['/components/','/components/potentiometers/','/products/cde-022/','/products/pot-short-cts-a/']){
        await check(browser,width,route);
      }
    }
    await check(browser,390,'/products/cde-022/',true);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
