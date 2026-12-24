// Run from the release root. Every request is intercepted. Fixture state
// exists in memory and uses the actual shipped UI and RPC transports.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('static'),host='https://herald.test';
const welcomeURL='https://apparitioninstruments.co.uk/?ref=welcome';

async function exercise(browser,width){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',locale:'en-GB'});
 context.setDefaultTimeout(8000);
 const errors=[],writes=[];
 let state='unconfigured',revision=0,mode='ok',accept=false,confirmations=0;
 const rule=()=>({id:'reserved',name:'Apparition Welcome Offer',description:'10% off eligible first direct order merchandise, verified email required. Cannot be combined with other offers.',code:'APPARITION10',kind:'offer',priority:0,state,revision,
  starts_at:null,ends_at:null,data:{products:[],categories:[],exclude:[],all:true,stacking:'exclusive',
   tiers:[{minimum:1,type:'percent',value:mode==='mismatch'?1500:1000}]}});
 const other={...rule(),id:'other',name:'Ordinary',code:'ORDINARY',revision:1,state:'draft'};
 const auth="({accessToken:async()=> 'fixture-only'})";
 const fixture={
  '/backend/public-config.mjs':"export const publicBackendConfig={url:'"+host+"',publishableKey:'fixture'};",
  '/admin/admin-auth.mjs':'export const createAdminAuth=()=>'+auth+';',
  '/backend/component-data.mjs':'export const createPublicComponentRepository=()=>({list:async()=>[]});'
 };
 const inline=(section,script)=>'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin/herald/herald.css">'+section+'<script type="module">'+script+'</script>';
 await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}}));
 await context.route('**/*',route=>{
  const q=route.request(),u=new URL(q.url()),name=u.pathname,method=q.method();
  const reject=()=>{errors.push(method+' '+name);return route.abort()};
  const reply=(body,status=200)=>route.fulfill({body:JSON.stringify(body),contentType:'application/json',status});
  if(u.origin!==host)return reject();
  if(name.startsWith('/rest/v1/')){
   if(name==='/rest/v1/rpc/welcome_offer_available'&&method==='POST'){
    if(q.headers().authorization||q.postData()!=='{}')return reject();
    if(mode==='offline')return reply({},503);
    return reply(mode==='alreadyActive'||state==='active');
   }
   if(q.headers().authorization!=='Bearer fixture-only')return reject();
   if(name==='/rest/v1/catalogue_delivery_v2'&&method==='GET')return reply([]);
   if(!name.startsWith('/rest/v1/rpc/')||method!=='POST')return reject();
   const body=q.postDataJSON();
   switch(name.split('/').pop()){
    case 'command63_financial_nexus':return reply({version:1,records:[],scopeRevision:'a'.repeat(64)});
    case 'masterwork_promotions':return reply([]);
    case 'herald_workspace':return body.p_document?reject():reply({revision:0,body:null});
    case 'welcome_campaign_summary':return mode==='noSummary'?reply({},403):reply({state,revision,redemptions:1,discountMinor:40,grossMinor:558,refundMinor:100,afterRefundsMinor:458});
    case 'coronation122b_workspace':{
     if(mode==='unavailable')return reply({},503);
     if(mode==='missing')return reply([other]);
     const r=rule();
     if(mode==='stale')r.revision++;
     if(mode==='duplicate')return reply([r,{...r,id:'duplicate'}]);
     return reply(state==='unconfigured'?[other]:[other,r]);
    }
    case 'welcome_campaign_config':
     writes.push(body);
     if(mode==='conflict'||revision!==body.p_expected)return reply({},409);
     state=body.p_state;revision++;
     return reply({state,revision});
    default:return reject();
   }
  }
  if(method!=='GET')return reject();
  if(name==='/')return route.fulfill({contentType:'text/html',body:inline('<div data-admin-app><main class="herald"><div id="herald"></div></main></div>',
   "import {mountAdminWorkspace} from '/admin/herald/entry.mjs';mountAdminWorkspace({document,auth:"+auth+"});")});
  if(name==='/offers')return route.fulfill({contentType:'text/html',body:inline('<main data-offer-studio></main>',"import '/commercial/offers-admin.mjs'")});
  if(Object.hasOwn(fixture,name))return route.fulfill({contentType:'text/javascript',body:fixture[name]});
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return reject();
  return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined});
 });
 try{
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async d=>{confirmations++;if(accept)await d.accept();else await d.dismiss()});
  const btn=name=>page.getByRole('button',{name,exact:true});
  const wait=t=>page.getByText(t,{exact:false}).first().waitFor();
  const checkAll=async()=>{
   const boxes=page.getByRole('checkbox');assert.equal(await boxes.count(),3);
   for(const c of await boxes.all())await c.check();
  };
  const refresh=async(type,expected)=>{mode=type;await btn('Refresh').click();await wait(expected)};
  await page.goto(host+'/#amplify');
  await wait('No saved rule');
  assert.equal(await page.getByText(welcomeURL,{exact:true}).count(),1);
  await btn('Copy welcome link').click();
  assert.equal(await page.evaluate(()=>window.copied),welcomeURL);
  await wait('£4.58');
  assert.deepEqual(writes,[]);
  await btn('Create draft').click();await wait('Saved terms match');
  const activate=btn('Activate offer');
  assert(await activate.isDisabled());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'HERALD overflow at '+width);
  if(process.env.WELCOME_REVIEW_DIR){
   fs.mkdirSync(process.env.WELCOME_REVIEW_DIR,{recursive:true});
   await page.screenshot({path:path.join(process.env.WELCOME_REVIEW_DIR,'herald-'+width+'.jpg'),type:'jpeg',quality:88,fullPage:true});
  }
  await checkAll();assert(await activate.isEnabled());
  await activate.click();assert.equal(confirmations,1);assert.equal(writes.length,1);
  accept=true;mode='mismatch';await activate.click();await wait('Campaign change unconfirmed');
  assert.equal(writes.length,1);assert(await activate.isDisabled());
  for(const failure of ['missing','unavailable','stale','duplicate','mismatch','offline','alreadyActive']){
   await refresh(failure,'Activation is blocked');await checkAll();assert(await activate.isDisabled());
  }
  await refresh('noSummary','Campaign status unavailable');assert.equal(await activate.count(),0);
  await refresh('ok','Saved terms match');await checkAll();
  await activate.evaluate(b=>{b.click();b.click()});
  await wait('Campaign status: active');
  assert.deepEqual(writes,[{p_state:'draft',p_expected:0},{p_state:'active',p_expected:1}]);
  await refresh('unavailable','You can still pause');await btn('Pause offer').click();
  await wait('Campaign status: paused');
  assert.deepEqual(writes.at(-1),{p_state:'paused',p_expected:2});
  await refresh('ok','Saved terms match');await checkAll();mode='conflict';
  await activate.click();await wait('Campaign change unconfirmed');
  assert(await activate.isDisabled());assert.equal(state,'paused');assert.equal(revision,3);
  // The generic editor must block both initial creation and renaming.
  mode='ok';await page.goto(host+'/offers');
  await wait('Save a draft and preview');
  const picker=page.locator('select[name=offer]');
  assert.equal(await picker.locator('option').count(),2);
  assert.equal(await page.getByRole('link',{name:/Manage APPARITION10/}).getAttribute('href'),'/admin/herald/#amplify');
  await page.locator('input[name=code]').fill('  apparition10  ');
  await btn('Save changes').click();await wait('APPARITION10 is reserved');
  await picker.selectOption('other');assert.equal(await page.locator('input[name=code]').inputValue(),'ORDINARY');
  await page.locator('input[name=code]').fill('APPARITION10');
  await btn('Activate').click();await wait('APPARITION10 is reserved');
  assert.deepEqual(errors,[]);assert.equal(writes.length,4);
  console.log('PASS HERALD II',width,'draft, consent, activation, pause, terms, failure states, offer editor, QR address');
 }finally{await context.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||process.env.CHROME_BIN,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{for(const width of [390,1440])await exercise(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
