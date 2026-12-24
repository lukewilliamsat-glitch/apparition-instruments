// Run from the release root. Browser requests are served entirely in memory.
// The shipped catalogue seeds exercise the production read adapters and resolver.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const root = path.resolve('static');
const origin = 'https://forge.test';
const local = name => import(pathToFileURL(path.join(root, name)).href);

async function setup(context, {stock = {}, store = 'OPEN'} = {}) {
  const {publicBackendConfig} = await local('backend/public-config.mjs');
  const {lesPaulKitAssembly: kit} = await local('admin/assemblies.mjs');
  const {initialComponents} = await local('admin/data.mjs');
  const d = kit.kitDefinition;
  const components = initialComponents().filter(c=>c.active).map(c=>({
    id:c.id, name:c.name, sku:c.sku, category:c.category, manufacturer:c.manufacturer,
    description:c.description, specs:c.specs, stock:stock[c.id] ?? 20,
    individually:c.individually, in_kits:c.inKits, sale_price:c.salePrice, kit_price:c.kitPrice,
    kit_price_quantity:c.kitPriceQuantity, product_content:{productTitle:c.productTitle,
      shortDescription:c.shortDescription, productSpecifications:c.productSpecifications,
      technicalSpecs:c.technicalSpecs, physicalSpecs:c.physicalSpecs}
  }));
  const rows = {
    catalogue_wiring_kits:[{id:kit.id, name:kit.name, category:kit.category, sku:kit.sku,
      slug:d.family, defaults:d.defaults, base_price:d.basePrice, builder_enabled:true,
      show_on_wiring_kits:true, builder_options:d.builderOptions, component_resolvers:d.componentResolvers}],
    kit_permitted_components:d.permittedComponentIds.map(component_id=>({assembly_id:kit.id, component_id})),
    catalogue_options:[], catalogue_components:components, catalogue_delivery_v2:components,
  };
  const operations = {
    get_site_operations:{store:{state:store,desired_state:store,
      ...(store==='ORDERS_PAUSED' ? {pause_from:new Date(Date.now()-60000).toISOString(),resume_at:null,
        updated_at:new Date().toISOString(),customer_title:'Orders paused',customer_message:'Browse or edit a kit while ordering is paused.'} : {})
    },server_time:new Date().toISOString()},
    public_news:[], public_commercial_destinations:{version:2,destinations:[]}, specimen115b_public:{assignments:[]}
  };
  const errors = [];
  await context.route('**/*', async route=>{
    const r = route.request(), u = new URL(r.url()), method = r.method();
    if (u.origin === origin && method === 'GET') {
      const file = path.resolve(root, '.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
      if (file.startsWith(root+path.sep) && fs.statSync(file,{throwIfNoEntry:false})?.isFile())
        return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined});
    }
    if (u.origin === 'https://fonts.googleapis.com' && method === 'GET' && r.resourceType()==='stylesheet')
      return route.fulfill({contentType:'text/css',body:'/* offline */'});
    if (u.origin === publicBackendConfig.url) {
      const headers = {'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'GET, OPTIONS, POST',
        'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info'};
      if (method==='OPTIONS') return route.fulfill({status:204,headers});
      const table = u.pathname.slice('/rest/v1/'.length), rpc = u.pathname.slice('/rest/v1/rpc/'.length);
      if (method==='GET' && u.pathname.startsWith('/rest/v1/') && Object.hasOwn(rows,table))
        return route.fulfill({headers,json:rows[table]});
      if (method==='POST' && u.pathname.startsWith('/rest/v1/rpc/') && Object.hasOwn(operations,rpc))
        return route.fulfill({headers,json:operations[rpc]});
    }
    errors.push('Blocked '+method+' '+u.origin+u.pathname);
    return route.abort();
  });
  return errors;
}
module.exports = {setup, origin};

async function unit() {
  const {assemblyArt} = await local('les-paul-kits/assembly-art.mjs');
  const {forgeProject} = await local('les-paul-kits/assembly.mjs');
  const {normaliseKit,resolveLesPaulKit} = await local('les-paul-kits/config.mjs');
  const {circuitForKit,diagramMarkup} = await local('les-paul-kits/diagram.mjs');
  const {projectFromCircuit} = await local('electronics/state/project.mjs');
  const {forgeCircuit} = await local('circuit-forge/model.mjs');
  const source = projectFromCircuit(forgeCircuit({position:'neck'},{neck:{volume:4,tone:6}}).circuit);
  source.electronics.responseAssumptions.cableC = 800;
  let count = 0;
  for (const wiring of ['50s','60s','modern'])
  for (const shaft of ['short','long'])
  for (const caps of ['sbe-200','nissei-033','cde-047','mixed'])
  for (const bleed of ['none','bleed-cap','bleed-prs','bleed-duncan']) {
    const state = normaliseKit({wiring,caps,shaft,bleed,matching:'precision',model:'<private text>'});
    const resolved = resolveLesPaulKit(state);
    const c = circuitForKit(state);
    const art = assemblyArt(c);
    assert.equal(art.includes('<private text>'),false);
    assert.equal(art.includes('xlink:href="#lp-bleed"'),state.bleed!=='none');
    assert.equal(art.includes('M232 0C259'),wiring==='50s');
    assert.equal(art.includes('436 0 458 0'),wiring==='modern');
    assert.equal(diagramMarkup(state),diagramMarkup(state,'all',null,{},false,'full',c));
    const next = forgeProject(source,state);
    assert.ok(next,JSON.stringify(state));
    assert.deepEqual(next.electronics.controlPositions,source.electronics.controlPositions);
    assert.equal(next.electronics.responseAssumptions.cableC,800);
    assert.deepEqual(next.extensions.kitSelection.configuration,state);
    assert.deepEqual(resolveLesPaulKit(state),resolved);
    count++;
  }
  assert.equal(forgeProject(source,normaliseKit({wiring:'modern',bleed:'bleed-premium'})),null);
  console.log('Kit assembly and reversible handoff passed for '+count+' cases. Unknown electrical values stayed in the builder.');
}

async function check(browser,width,scenario='build') {
  const phone=width<960;
  const context=await browser.newContext({viewport:{width,height:phone?850:960},locale:'en-GB',
    reducedMotion:'reduce',serviceWorkers:'block',isMobile:phone,hasTouch:phone});
  const errors = await setup(context,scenario==='stock'?{stock:{'cde-047':0}}:scenario==='pause'?{store:'ORDERS_PAUSED'}:{});
  context.setDefaultTimeout(12000);
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const $=selector=>page.locator(selector);
  const shot=name=>page.screenshot({path:'qa-kit/'+name+'-'+width+'.png',animations:'disabled'});
  const activate=async selector=>{
    await $(selector).focus();
    await page.keyboard.press('Enter');
  };
  const price=async amount=>{
    assert.equal(await $('#kit-price').textContent(),amount);
    assert.equal(await $('#builder-total').textContent(),amount);
  };
  const fits=async()=>{
    assert.deepEqual(await page.evaluate(()=>{
      const nodes=[document.documentElement,...document.querySelectorAll('#kit-assembly,.lp-caption,.lp-inspector,.lp-strip,.u-locations,#kit-project-context')];
      return nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className||n.tagName);
    }),[]);
  };
  const choose=async (name,value)=>{
    const section=$('[data-option="'+name+'"]');
    if (!await section.evaluate(n=>n.open)) await section.locator('summary').first().click();
    await $('input[name="'+name+'"][value="'+value+'"]').check();
  };
  try {
    await page.goto(origin+'/les-paul-kits/');
    await $('#kit-assembly [data-cap=neck]').waitFor();
    await page.waitForFunction(()=>!!window.apparitionStoreState);
    await page.evaluate(()=>document.fonts.ready);
    await fits();
    await price('£59.99');
    if (scenario!=='build') {
      assert.equal(await $('#add-to-basket').isDisabled(),true);
      if (scenario==='pause') assert.match(await $('[data-site-announcement]').textContent(),/Orders paused/);
      if (scenario==='stock') {
        await activate('[data-inspect=bridgeCap]');
        assert.match(await $('.lp-description').textContent(),/Out of stock/);
        await choose('caps','cde-022');
        assert.equal(await $('#add-to-basket').isEnabled(),true);
      }
      assert.deepEqual(errors,[]);
      console.log(scenario+' guard passed');
      return;
    }
    await shot('start');
    assert.equal(await $('#kit-assembly .lp-spot').count(),6);
    assert.equal(await $('#treble-bleed-options').evaluate(group=>group.disabled && group.querySelector('input[value=none]').matches(':disabled')),true);
    assert.equal(await $('#add-to-basket').isEnabled(),true);
    assert.equal(await $('[data-cap=neck]').first().textContent(),'0.022 µF');
    assert.equal(await $('[data-cap=bridge]').first().textContent(),'0.047 µF');
    const contacts=await $('.lp-spot').evaluateAll(nodes=>nodes.every(n=>{
      const r=n.getBoundingClientRect();
      return n.getAttribute('aria-label') && r.width>=44 && r.height>=44;
    }));
    assert.equal(contacts,true);
    await $('#show-assembly').click();
    await activate('[data-inspect=neckCap]');
    assert.equal(await $('[data-inspect=neckCap]').getAttribute('aria-pressed'),'true');
    await shot('assembly');
    await activate('.lp-edit');
    assert.equal(await page.evaluate(()=>document.activeElement.name),'neckCap');
    await $('select[name=neckCap]').selectOption('nissei-033');
    assert.equal(await $('[data-cap=neck]').first().textContent(),'0.033 µF');
    assert.equal(await $('[data-cap=bridge]').first().textContent(),'0.047 µF');
    await choose('wiring','modern');
    await choose('bleed','bleed-duncan');
    assert.equal(await $('#kit-assembly .lp-art').evaluate(n=>n.innerHTML.includes('#lp-bleed"')),true);
    await price('£69.99');
    await $('#show-assembly').click();
    await fits();
    await shot('modern');
    const link=$('#kit-project-context a');
    const outbound=new URL(await link.getAttribute('href'),origin);
    const ap=JSON.parse(outbound.searchParams.get('ap'));
    assert.equal(outbound.searchParams.get('mode'),'guitar');
    assert.equal(ap.electronics.configuration.neckCap,'0.033');
    assert.equal(ap.electronics.configuration.bleed,'duncan');
    assert.equal(Object.hasOwn(ap,'extensions'),false);
    if(width===1440) {
      await page.goto(outbound.href);
      await page.waitForFunction(()=>document.querySelector('#forge-kit[href*="config="]:not([hidden])'));
      const back=new URL(await $('#forge-kit').getAttribute('href'),origin);
      const kit=JSON.parse(back.searchParams.get('config'));
      assert.equal(kit.neckCap,'nissei-033');
      assert.equal(kit.bleed,'bleed-duncan');
      assert.equal(kit.jack,'none');
      await page.goto(back.href);
      await $('#kit-assembly [data-cap=neck]').waitFor();
      assert.match(await link.textContent(),/Return to project/);
      await price('£69.99');
      await page.waitForFunction(()=>!document.querySelector('#add-to-basket').disabled);
    }
    await $('.u-locations [href="#live-preview"]').click();
    await $('[data-kit-view=kit]').click();
    assert.equal(await $('#live-diagram').getAttribute('data-view'),'kit');
    await $('.u-locations [href="#kit-review"]').click();
    assert.equal(await $('#view-installation').evaluate(n=>new URL(n.href).pathname),'/wiring-generator/');
    await $('#add-to-basket').click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('apparition.basket.v1')).items);
    assert.equal(saved.length,1);
    assert.equal(saved[0].record.pricing.total,6999);
    assert.equal(saved[0].record.configuration.neckCap,'nissei-033');
    assert.equal(saved[0].record.configuration.bleed,'bleed-duncan');
    await page.goto(origin+'/les-paul-kits/?edit='+saved[0].id);
    await $('#kit-assembly [data-cap=neck]').waitFor();
    assert.match(await $('#add-to-basket').textContent(),/Save changes/);
    await price('£69.99');
    await choose('wiring','50s');
    assert.equal(await $('#treble-bleed-options').evaluate(group=>group.disabled && group.querySelector('input[value=none]').matches(':disabled')),true);
    assert.equal(await $('#kit-assembly .lp-art').evaluate(n=>n.innerHTML.includes('#lp-bleed"')),false);
    await price('£59.99');
    await $('#kit-options [type=reset]').click();
    await page.waitForFunction(()=>document.querySelector('#kit-assembly [data-cap=neck]').textContent==='0.022 µF');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('apparition.basket.v1')).items),saved);
    assert.deepEqual(errors,[]);
    console.log('Builder '+width+'px passed');
  } catch(error) {
    await shot('failure-'+scenario).catch(()=>{});
    console.error(width,errors,await page.locator('body').innerText().then(t=>t.slice(0,700)).catch(()=>''));
    throw error;
  } finally {await context.close();}
}
async function main() {
  await unit();
  if (process.argv.includes('--unit')) return;
  fs.mkdirSync('qa-kit',{recursive:true});
  const browser=await require('playwright').chromium.launch({
    executablePath:process.env.CHROME||process.env.CHROME_BIN,args:['--no-sandbox']});
  try {
    for(const width of [390,1440,320]) await check(browser,width);
    await check(browser,390,'stock');
    await check(browser,1440,'pause');
  } finally {await browser.close();}
}
if (require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
