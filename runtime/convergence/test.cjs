const fs=require('node:fs'),assert=require('node:assert/strict');
const {launch,open}=require('./fixture.cjs');
const previous=process.env.CV_BASE||'before';
fs.mkdirSync('review',{recursive:true});
const checks=[];
function pass(message){checks.push(message);console.log('PASS CONVERGENCE',message)}
async function size(p){
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame)});
 const excess=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert(excess<=1,'Page overflow by '+excess+'px at '+p.viewportSize().width+' '+new URL(p.url()).pathname);
}
async function shot(p,key){
 await size(p);
 const width=p.viewportSize().width;
 if([390,1366].includes(width)){
  await p.waitForTimeout(140);
  await p.screenshot({path:'review/convergence-'+key+'-'+width+'.jpg',quality:94,scale:'css'});
 }
}
async function visit(b,w,path,perform,options={}){
 const ctx=await open(b,w,path,options),{p,errors}=ctx;
 try{
  await perform(p,ctx);
  await size(p);assert.deepEqual(errors,[]);
 }catch(error){
  console.error(path,w,errors,await p.locator('main').innerText({timeout:900}).then(s=>s.slice(0,550)).catch(()=>''));throw error;
 }finally{await p.close()}
}
const cart=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('apparition.basket.v1')).items);
const label=(p,name)=>p.getByRole('button',{name,exact:true});
const statusURL='/checkout/success/?session_id=cs_live_Fixture0001';
const top=p=>p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
async function customers(b){
 for(const w of [1366,390]){
  await visit(b,w,'/basket/',async p=>{
   await p.waitForSelector('.cv-step');await shot(p,'basket');
   const first=p.locator('.basket-item').first();
   await first.locator('summary').click();await first.locator('.basket-specs').waitFor();
   await first.locator('.cv-step').last().click();assert.equal((await cart(p))[0].quantity,3);
   await first.locator('.cv-step').first().click();assert.equal((await cart(p))[0].quantity,2);
   assert(await p.locator('.basket-item').last().locator('.cv-step').first().isDisabled());
   await p.locator('.basket-actions>button').last().click();assert.equal((await cart(p)).length,1);
   await p.click('.basket-total a[href="/checkout/"]');await p.waitForSelector('.cv-rate');
   assert.match(await p.innerText('.cv-payable'),/£9\.63/);
   pass(w+' details, quantity controls, removal and checkout with one line');
  });
  await visit(b,w,'/checkout/',async(p,{actions})=>{
   await p.waitForSelector('#checkout-submit:enabled');
   assert.equal(await p.locator('.cv-rate').count(),2);
   assert.match(await p.innerText('.cv-payable'),/£14\.62/);
   await shot(p,'checkout');
   await p.locator('.cv-rate').last().click();
   assert.equal(await p.inputValue('select[aria-describedby=delivery-method-details]'),'tracked');
   assert.match(await p.innerText('#delivery-method-details'),/tracked/);
   assert.match(await p.innerText('.cv-payable'),/£16\.62/);
   assert.equal(await p.textContent('.cv-due strong'),'£16.62');
   if(w===390)await p.locator('#checkout-submit').scrollIntoViewIfNeeded();
   await shot(p,'delivery');
   await p.fill('[name=promoCode]','TEST');
   await label(p,'Apply code').click();await label(p,'Remove code').waitFor();
   await p.locator('.cv-rate').last().click();
   await p.click('#checkout-submit');
   await p.waitForFunction(()=>!document.getElementById('checkout-submit')?.closest('form')?.matches('[aria-busy=true]'));
   const payload=actions.find(x=>x.action!=='quote');
   assert.equal(payload?.expectedDeliveryPence,365);assert.equal(payload?.deliveryMethod,'tracked');
   assert.equal(payload?.code,'TEST');assert.equal(payload?.items.length,2);
   assert.equal(actions.filter(x=>x.action!=='quote').length,1);
   assert.equal(new URL(p.url()).hostname,'fixture.test');
   pass(w+' live quote selection, promotion, confirmation total and intercepted checkout request');
  });
  await visit(b,w,'/account/',async p=>{
   await p.waitForSelector('#signin-form');await shot(p,'account');
   await p.click('[data-view=signup]');await p.waitForSelector('#signup-form');
   await p.click('.account-tabs [data-view=signin]');await p.click('[data-view=recover]');
   await p.waitForSelector('#recovery-request-form');pass(w+' account registration and recovery views');
  });
  await visit(b,w,'/account/',async p=>{
   await p.waitForSelector('#my-orders-list a');await shot(p,'history');await p.click('#my-orders-list a');
   await p.waitForSelector('#order-detail .stage.current');
   assert.match(await p.innerText('#order-detail .stage.current'),/In Production/);
   assert.match(await p.innerText('#order-detail'),/£14\.62/);await shot(p,'order');
   pass(w+' fixture account history, order progress and totals');
  },{mode:'member'});
  await visit(b,w,statusURL,async p=>{
   await p.getByText('Thank you for your order.').waitFor();
   assert.match(await p.innerText('#order-reference'),/AI-001042/);await shot(p,'paid');pass(w+' confirmed order and reference');
  });
 }
 await visit(b,320,'/basket/',async p=>{
  await p.waitForSelector('.empty-basket');assert(!await p.isVisible('main a[href="/checkout/"]'));
  pass('empty basket without payment action');
 },{saved:[]});
 await visit(b,768,'/checkout/?checkout=cancel',async p=>{
  await p.waitForSelector('#checkout-submit:enabled');assert.match(await p.innerText('main'),/cancelled/);
  assert.match(await p.innerText('.cv-rate'),/Free/);assert.equal((await cart(p)).length,2);
  pass('cancelled checkout retains basket and free shipping quote');
 },{mode:'free'});
 await visit(b,320,'/checkout/',async p=>{
  await p.getByRole('button',{name:/Retry delivery/}).click();await p.waitForSelector('#checkout-submit:enabled');
  assert.match(await p.innerText('.cv-payable'),/£14\.62/);pass('failed delivery estimate and retry');
 },{mode:'retry'});
 await visit(b,390,'/checkout/',async(p,{actions})=>{
  await p.waitForSelector('.store-pause-note');
  assert(!await p.isVisible('#checkout-submit:enabled'));assert(!actions.some(x=>x.action!=='quote'));
  pass('paused ordering guard');
 },{mode:'paused'});
 await visit(b,390,'/basket/',async p=>{
  await p.waitForSelector('.basket-item[data-unavailable]');assert(!await p.isVisible('main a[href="/checkout/"]'));
  assert.equal((await cart(p)).length,1);pass('unavailable selection retained without invented price or checkout');
 },{saved:[{id:'item-a',product:'component',sku:'unknown-component',quantity:2}]});
 for(const [payment,txt] of [['pending','confirming your payment'],['refunded','refund recorded'],['error','could not confirm'],['missing','has not been confirmed']]){
  await visit(b,320,payment==='missing'?'/checkout/success/':statusURL,async p=>{
   await p.locator('#order-title').filter({hasText:txt}).waitFor();
   assert.doesNotMatch(await p.innerText('main'),/ORDER CONFIRMED/);pass('payment status '+payment);
  },{payment});
 }
}
async function guide(b){
 for(const w of [1366,390,320])await visit(b,w,'/wiring-kits/help-me-choose/',async p=>{
  const stage=p.locator('#guide-stage');
  await stage.locator('input[name=guitar]').first().waitFor({state:'attached'});
  await shot(p,'guide');const next=stage.locator('.guide-actions button:not(.secondary)');
  await next.click();assert.match(await p.innerText('#guide-status'),/Choose/);
  const answer=async(key,value)=>stage.locator('label').filter({has:p.locator('[name="'+key+'"][value="'+value+'"]')}).click();
  for(const step of [{guitar:w===320?'prs':'les-paul'},{pickups:'humbuckers'},{scope:'full'},{volume:'often',clarity:'yes',feel:'independent'},{hardware:w===390?'keep':'replace'},{shaft:'short'},{matching:'yes'}]){
   for(const [key,value]of Object.entries(step))await answer(key,value);
   await next.click();await size(p);
  }
  if(w===320){
   assert(!await p.isVisible('#guide-stage a[href*="les-paul-kits"]'));assert(await p.isVisible('#guide-stage a[href*="wiring-kits"]'));
   pass('unsupported guitar stays outside builder');return;
  }
  const target=stage.locator('a[href*="les-paul-kits"]');
  const configuration=JSON.parse(new URL(await target.evaluate(a=>a.href)).searchParams.get('config'));
  assert.equal(configuration.jack,w===390?'none':'jack-pureTone');
  assert.equal(configuration.selector,w===390?'none':'switch-switchcraft');
  assert.equal(configuration.matching,'precision');assert.equal(configuration.bleed,'bleed-prs');
  assert.doesNotMatch(await stage.innerText(),/Two 0\.022µF 715P capacitors/);
  await stage.evaluate(e=>e.scrollIntoView());await shot(p,'recommendation');
  await target.click();await p.waitForSelector('.kit-main:not([hidden]) #add-to-basket:enabled');
  await p.click('#add-to-basket');await p.click('.u-notice a[href="/basket/"]');
  await p.waitForSelector('.cv-spec');assert.match(await p.innerText('.cv-spec summary'),/Kit specification/);
  const [row]=await cart(p);
  for(const k of ['matching','wiring','jack','selector','bridgeCap','neckCap','bleed'])assert.equal(row.configuration[k],configuration[k],k);
  await shot(p,'kit');await p.click('main a[href*="les-paul-kits/?edit="]');
  await p.waitForSelector('.kit-main:not([hidden]) #live-diagram');
  assert(await p.isChecked('[name=wiring][value=modern]'));
  pass(w+' guide through builder, saved component choices and kit editing');
 },{saved:[]});
}
async function benches(b){
 const designer='/treble-bleed-designer/',generator='/wiring-generator/';
 for(const w of [1366,390]){
  let graph,diagram;
  for(const root of [previous,'static']){
   await visit(b,w,designer,async p=>{
    await p.waitForSelector('#response-graph svg');
    await p.selectOption('[name=type]','duncan');
    const drawing=await p.locator('#response-samples').innerHTML();assert(drawing.includes('dB'));
    if(root===previous){graph=drawing;return}
    assert.equal(drawing,graph);
    // The repository seed omits structured electrical ratings. First exercise
    // the unmatched state, then add ratings to this page's in-memory fixture.
    await p.getByText(/No exact catalogue match/).waitFor();
    assert(!await label(p,'View matches ↓').isVisible());
    await p.evaluate(async()=>{
     const {productById}=await import('/components/catalogue.mjs?build=afbac1358e782b588d222960eebb03f170a026bb');
     productById('bleed-duncan').technicalSpecs={trebleBleed:{topology:'parallel',capacitor:{value:1,unit:'nF'},resistorKohms:150}};
    });
    await p.selectOption('[name=type]','duncan');
    await p.waitForSelector('#matching-products a[href]');
    await top(p);await shot(p,'designer');
    assert(await label(p,'View matches ↓').isVisible());
    await p.click('#freeze-reference');assert(await p.isVisible('#clear-reference'));
    await p.click('#clear-reference');
    await label(p,'View matches ↓').click();await shot(p,'matches');
    const product=p.locator('#matching-products button:enabled').first();await product.click();
    assert((await cart(p)).some(item=>item.sku.includes('bleed')));
    await p.selectOption('[name=type]','none');assert(!await p.isVisible('#matching-products'));
    assert(await p.isVisible('.cv-tools a[href="/components/treble-bleeds/"]'));
    pass(w+' response unchanged, reference controls and matching part to basket');
   },{root,saved:[]});
   await visit(b,w,generator,async p=>{
    await p.waitForSelector('#generator-mount svg');
    const svg=await p.locator('#generator-mount svg').innerHTML();
    if(root===previous){diagram=svg;return}
    assert.equal(svg,diagram);
    assert(await p.evaluate(()=>!!document.querySelector('#generator-viewport + .guided-workshop')));
    await shot(p,'wire');
    await label(p,'Diagram').click();await shot(p,'diagram');
    if(w===390)await p.click('#generator-options summary');
    await p.selectOption('#generator-form [name=wiring]','60s');
    const target=await p.getAttribute('#build-kit','href');
    assert.equal(await p.getAttribute('.cv-tools a:last-child','href'),new URL(target,p.url()).href);
    assert.equal(JSON.parse(new URL(target,p.url()).searchParams.get('config')).wiring,'60s');
    await label(p,'Guided build').click();await label(p,'Start Guided Build').click();
    await label(p,'Building from scratch').waitFor();
    pass(w+' original wiring SVG, 60s kit handover and guided build route');
   },{root});
  }
  await visit(b,w,'/circuit-forge/',async p=>{
   await p.waitForSelector('#forge-mode-physical:not([hidden])');
   await p.waitForSelector('.cv-handover',{state:'attached'});await shot(p,'forge');
   await label(p,'Build / Parts').click();await p.waitForSelector('#forge-logical-parts details[open]');
   assert.equal(await p.locator('#forge-logical-parts .cv-families a').count(),3);
   await shot(p,'parts');await label(p,'Find possible catalogue matches').click();
   await p.getByText(/Possible value matches only/).first().waitFor();
   await label(p,'Signal Lab').click();
   assert(await p.locator('#forge-design-bleed').evaluate(e=>e.hidden));
   await p.click('[data-lab-pickup=neck]');await p.waitForSelector('#forge-response-graph svg');
   await top(p);await shot(p,'lab');
   if(w===390)await p.click('.cv-continue');
   await p.waitForSelector('#forge-design-bleed');await shot(p,'transfers');
   const wire=await p.locator('#forge-view-wiring').evaluate(a=>a.href);
   const guided=await p.locator('#forge-guided-build').evaluate(a=>a.href);
   assert(new URL(wire).searchParams.get('sf'));assert.equal(new URL(guided).searchParams.get('build'),'guided');
   await p.click('#forge-design-bleed');await p.waitForSelector('#designer-source-circuit');
   assert.equal(await p.locator('#designer-source-circuit').evaluate(a=>a.href),await p.locator('.cv-tools .cv-revisit').evaluate(a=>a.href));
   await p.click('#designer-inputs button[type=reset]');assert(!await p.isVisible('.cv-tools .cv-revisit'));
   await p.goto(wire);await p.waitForSelector('#generator-mount svg');
   assert(await p.isVisible('.cv-tools a[href*="circuit-forge"]'));
   await p.goto(guided);await p.waitForSelector('.guided-workshop[data-guided-entry=true]');
   assert(await p.evaluate(()=>!!document.querySelector('.bench-control-region + .guided-workshop')));
   pass(w+' Forge parts search, guarded Signal Lab, designer and both wiring handovers');
  });
 }
 for(const [path,sel] of [['/faq/','.faq-group summary'],['/contact/','main'],['/services/','main'],['/luthier-hub/','main']]){
  await visit(b,320,path,async p=>{
   await p.waitForSelector(sel);
   assert(await p.isVisible('.site-header'));
   if(path==='/faq/'){await p.locator(sel).first().click();assert(await p.isVisible('.faq-group details[open]'))}
   pass('compact navigation and layout '+path);
  });
 }
}
(async()=>{
 const b=await launch();
 try{
  for(const fn of [customers,guide,benches])await fn(b);
  fs.writeFileSync('review/convergence.txt',checks.join('\n')+'\n');
  console.log('Convergence review passed',checks.length);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
