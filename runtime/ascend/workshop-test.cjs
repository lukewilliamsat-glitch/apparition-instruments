const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setup,origin}=require('../forge2/kit-test.cjs');
const load=s=>import(path.resolve('static',s));
const out='qa-workshop/';
async function unit(){
 const {brief}=await load('services/brief.mjs'),{projectURL}=await load('electronics/state/project.mjs');
 const {references,createReference}=await load('electronics/instrument/configuration.mjs');
 for(const ref of Object.keys(references)){
  const i=createReference(ref);i.label='PRIVATE';i.extensions={private:'PRIVATE'};
  const link=projectURL('/services/#electronics',{version:1,electronics:{version:2,instrument:i},name:'PRIVATE',contextId:'PRIVATE'},{share:true});
  const text=brief(new URL(link,origin).search);
  assert(!text.includes('PRIVATE')&&!link.includes('PRIVATE'));
  assert(text.includes(i.layout)&&text.includes('µF')&&text.length<700);
 }
 assert.throws(()=>brief('?ap=invalid'));
 const publicFiles=fs.readdirSync('static',{recursive:true}).filter(s=>s.endsWith('.html')&&!s.startsWith('admin/'));
 let n=0;
 for(const f of publicFiles){
  const text=fs.readFileSync('static/'+f,'utf8');
  assert(!/Circuit Forge|>\s*Grimoire|href="\/grimoire\/(?:[?#][^"]*)?"/i.test(text),f);
  if(text.includes('data-reading=')){assert(text.includes('/luthier-hub/#library'));n++}
 }
 assert.equal(n,34);
 assert(!fs.readFileSync('static/specimen-vault/nav.mjs','utf8').includes('admin-auth'));
 assert(fs.readFileSync('static/admin/application.mjs','utf8').includes('/admin/specimen-vault/'));
 console.log(n,'guide ribbons, public names, admin-only entry and private design redaction passed.');
}
async function exercise(browser,width){
 const context=await browser.newContext({viewport:{width,height:width>960?990:870},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=await setup(context),p=await context.newPage();
 const $=q=>p.locator(q);
 const fit=async()=>assert.deepEqual(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1?[...document.querySelectorAll('main *')].filter(n=>n.getBoundingClientRect().right>innerWidth+3).map(n=>n.id||n.className).slice(0,6):[]),[]);
 const go=async path=>{await p.goto(origin+path);await p.evaluate(()=>document.fonts.ready)};
 const shot=async n=>p.screenshot({path:out+width+'-'+n+'.jpg',quality:93,animations:'disabled'});
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
 const reply={headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'apikey,content-type,accept','access-control-allow-methods':'GET, POST, OPTIONS'}};
 const data=(await load('services/options.mjs')).services.map((s,i)=>({id:s.id,name:s.name,price_pence:s.pence,display_order:i,category:s.category,description:s.description,pricing:i===0?'from':'fixed'}));
 data.push({id:'harness-fitting',name:'Harness installation',price_pence:null,display_order:9,category:'electronics',description:'Fit a prewired harness to your guitar.',pricing:'quote'});
 let sends=0,body;
 await context.route('**/rpc/workshop114a_catalogue',r=>r.fulfill({...reply,json:{schema:1,services:data}}));
 await context.route('**/functions/v1/contact-enquiry',r=>{
  if(r.request().method()==='POST'){sends++;body=r.request().postDataJSON()}
  return r.fulfill({...reply,json:{state:'sent'}});
 });
 try{
 await go('/luthier-hub/');
 await $('#diagnostic h3').waitFor();await fit();await shot('hub');
 await $('.study-options button').nth(2).click();assert.match(await $('#study-article').innerText(),/22 nF/);
 for(let i=0;i<4;i++)for(let j=0;j<3;j++){
  await $('.finder-choices button').nth(i).click();
  await $('.finder-choices button').nth(j).click();
  const dest=await $('#diagnostic .edition-links a').last().getAttribute('href');
  assert(fs.existsSync('static'+dest+'index.html'),dest);await fit();
  if(i===2&&j===1){await $('#fault-finder').evaluate(n=>n.scrollIntoView({behavior:'instant'}));await shot('check')}
  await $('#diagnostic button').last().click();
 }
 await $('#hub-stations a[href="#paths"]').click();await $('.g-questions').waitFor();
 await $('[data-question="tone"]').click();await $('#path-tone').waitFor();
 await $('#path-tone .study-link').click();await $('#g-graph svg').waitFor();
 assert.equal(await $('#g-preset').inputValue(),'caps');await fit();
 await $('#g-knob').press('ArrowLeft');await shot('study');
 await $('#hub-stations a[href="#library"]').click();await $('#hub-search').fill('22 nF');
 await $('.keep-guide:visible').first().click();await $('#hub-reset').click();await $('#hub-saved').click();
 assert.equal(await $('.keep-guide:visible').count(),1);
 await p.reload();await $('#hub-saved').click();assert.equal(await $('.keep-guide:visible').count(),1);
 await go('/grimoire/?topic=bleed#library');await p.waitForURL('**/luthier-hub/?topic=legacy-bleed#library');
 assert((await $('.keep-guide:visible').count())>0);
 await go('/grimoire/#path-harness');await $('#path-harness').waitFor();
 await $('#path-harness li a').first().click();await $('.g-route a').last().click();await $('.g-route').waitFor();
 assert.match(await $('.g-route').textContent(),/Step 2/);
 await $('.g-ribbon>a').first().click();await $('#path-harness').waitFor();
 await go('/services/');await $('[data-service=setup]').waitFor();await fit();await shot('services');
 assert.match(await $('[data-service=setup] .service-price').textContent(),/From/);
 await $('#service-choices [href="#electronics"]').click();await $('[data-service=harness-fitting]').waitFor();
 assert.match(await $('[data-service=harness-fitting] .service-price').textContent(),/quotation/);await fit();
 await p.evaluate(()=>document.querySelector('#services').scrollIntoView({behavior:'instant'}));await shot('electronics');
 const {projectURL}=await load('electronics/state/project.mjs');
 await go(projectURL('/services/#electronics',{version:1,electronics:{version:1,configuration:{wiring:'50s'}}},{share:true}));
 await $('#from-forge').waitFor();assert.match(await $('[name=electronics]').inputValue(),/50s wiring/);
 await $('[data-service=standard-rewire] a').click();await $('#service-pick').waitFor();await fit();await shot('request');
 await $('[name=name]').fill('Workshop Sample');await $('[name=email]').fill('bench@example.invalid');
 await $('[name=guitar]').fill('Example HH');const send=$('#service-enquiry [type=submit]');
 data.find(x=>x.id==='standard-rewire').price_pence+=500;
 await send.click();await $('#enquiry-status[data-state=error]').waitFor();assert.equal(sends,0);
 await send.click();await $('#enquiry-success').waitFor();assert.equal(sends,1);
 assert(body.message.includes('50s wiring')&&body.message.includes('£70'));
 await go('/');
 assert(await p.evaluate(()=>+getComputedStyle(document.querySelector('.ph-stage')).zIndex>+getComputedStyle(document.querySelector('.ph-shade')).zIndex));
 assert.equal(await $('[data-specimen-nav]').count(),0);
 if(width===1440){
  await go('/circuit-forge/');await $('#sf-instrument:visible').waitFor();
  await $('.forge-shell-views').getByRole('button',{name:'Build / Parts',exact:true}).click();
  const link=$('#sf-rewire-link');await link.waitFor();
  assert.equal(await link.getAttribute('target'),'_blank');assert.match(await link.getAttribute('rel'),/noopener/);
  assert.equal(await link.getAttribute('href'),'/services/#electronics');
  await $('#sf-include-design').check();
  const launch=p.waitForEvent('popup');await link.click();const child=await launch;
  await child.locator('#from-forge').waitFor();assert.match(await child.locator('[name=electronics]').inputValue(),/µF/);
  assert(new URL(p.url()).pathname==='/circuit-forge/');assert(await child.evaluate(()=>!window.opener));
  await child.close();
  assert(await p.evaluate(()=>[...document.querySelectorAll('a[href*="/components/"]')].some(a=>a.target==='_blank')));
 }
 assert.deepEqual(errors,[]);
 console.log('Passed',width,'12 diagnostic outcomes, guide routes, saved filters, workshop catalogue, price refresh, mock enquiry, grid and tabs');
 } catch(e){await shot('failure');console.log(p.url().split('?')[0],errors.slice(0,5));throw e}
 finally{await context.close()}
}
(async()=>{
 await unit();if(process.argv.includes('--unit'))return;
 const {chromium}=require('playwright');fs.mkdirSync(out,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{for(const width of [1440,390,320])await exercise(b,width)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
