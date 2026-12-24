// Private account acceptance. All records are synthetic and all HTTP is served
// in process. Nothing is read from or written to customer accounts.
const {origin,setup}=require('../forge2/kit-test.cjs');
const assert=require('node:assert/strict'),uuid=()=>crypto.randomUUID();
const {pathToFileURL}=require('node:url'),path=require('node:path');
const local=file=>import(pathToFileURL(path.resolve('static',file)).href);
const deniedTitle='Other owner guitar';
const owner=uuid(),other=uuid(),confirmed={id:owner,email:'player@example.test',email_confirmed_at:'2026-10-02T10:00:00Z'};
const db={projects:[],versions:[],revisions:[],operations:[]};
function values(overrides={}){
 return {title:'Midnight',state:'installed',maker:'Epiphone',model:'Les Paul Standard',year:'2008',serial:'SECRET-SERIAL',notes:'SECRET-NOTE',tuning:'Drop C',neck:'Black Winter',neckDCR:'12.73',middle:'',middleDCR:'',bridge:'JB',bridgeDCR:'16.2',...overrides};
}
function put(data){
 const prior=db.projects.find(p=>p.id===data.project_id);
 assert(!prior||prior.owner_id===owner&&prior.version===data.expected_version);
 const id=prior?.id||uuid(),revision=uuid(),version=prior?prior.version+1:1;
 const updated_at='2026-12-'+String(17+version).padStart(2,'0')+'T10:00:00Z';
 const project={...data.snapshot.metadata,id,version,owner_id:owner,lifecycle:'ACTIVE',updated_at,current_revision_id:revision};
 db.projects=[project,...db.projects.filter(p=>p.id!==id)];
 db.revisions.unshift({id:revision,project_id:id,sequence:version,name:data.name,snapshot:data.snapshot,created_at:updated_at});
 db.versions.unshift({project_id:id,revision_id:revision,workspace:data.workspace});
 return project;
}
async function unit(){
 const G=await local('forge-pro/guitar-record.mjs');
 const auth={async getSession(){return {data:{session:{user:confirmed,access_token:'fixture'}}};},async getUser(){return {data:{user:confirmed}};}};
 const calls=[];
 const request=async (url,{body})=>{
  if(url.endsWith('forge_capabilities'))return Response.json(['forge.projects.cloud']);
  if(url.endsWith('forge_instrument_command')){
   calls.push(JSON.parse(body).p_data);return Response.json({code:'40001'},{status:409});
  }
  if(url.includes('forge_projects?'))return Response.json([{owner_id:other,lifecycle:'ACTIVE'},{owner_id:owner,lifecycle:'ARCHIVED'}]);
  throw Error('Unexpected endpoint');
 };
 const book=await G.openBook(auth,owner,request);
 assert.deepEqual(await book.list(),[]);
 await assert.rejects(book.read({owner_id:other}),/same confirmed/);
 for(const name of Object.keys(G.starters)){
  const local=G.startingProject(name),ids=new Map();
  local.electronics.instrument.label='SECRET-LABEL';
  local.electronics.instrument.extensions.private='SECRET-EXTENSION';
  const payload=G.composeRecord({values:values(),local,ids});
  assert.equal(payload.workspace.components.length,2);
  assert.equal(payload.workspace.components[0].fields.measured_dcr_ohm,12730);
  assert.equal(payload.snapshot.metadata.instrument.serial,'SECRET-SERIAL');
  for(const url of [G.openLink({local}),G.openLink({local},true)]){
   assert(url);assert(!decodeURIComponent(url).includes('SECRET-'));
  }
  assert.deepEqual(G.composeRecord({values:values(),local,ids}),payload);
 }
 const payload=G.composeRecord({values:values(),local:G.startingProject(),ids:new Map()});
 await assert.rejects(book.save(payload),/another session/);
 await assert.rejects(book.save(payload),/another session/);
 assert.equal(calls.length,2);assert.equal(calls[0].request_id,calls[1].request_id);
 auth.getUser=async()=>({data:{user:{...confirmed,id:other}}});
 await assert.rejects(book.save(payload),/same confirmed/);
 assert.equal(calls.length,2);
 book.close();await assert.rejects(book.list(),/same confirmed/);
 console.log('PASS guitar records, '+Object.keys(G.starters).length+' starter circuits, redacted handoffs, retry IDs, ownership and stale revisions');
}
async function fixture(context){
 const errors=await setup(context);
 const {publicBackendConfig}=await local('backend/public-config.mjs');
 const G=await local('forge-pro/guitar-record.mjs');
 db.projects=[];db.revisions=[];db.versions=[];db.operations=[];
 put(G.composeRecord({local:G.startingProject('tele'),ids:new Map(),values:values({title:'Butterscotch',year:'2018',maker:'Fender',model:'Telecaster',tuning:'Standard',neck:'Twisted Tele',bridge:'Broadcaster'})}));
 put(G.composeRecord({local:G.startingProject('prs-hh'),ids:new Map(),values:values({title:'The double cut',year:'2020',maker:'PRS',model:'SE Custom 24',state:'planned',tuning:'Drop B'})}));
 put(G.composeRecord({local:G.startingProject('les-paul'),ids:new Map(),values:values()}));
 const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version'};
 const session={user:confirmed,token_type:'bearer',refresh_token:'test-only',access_token:'offline-fixture',expires_at:Math.floor(Date.now()/1000)+2700,expires_in:2700};
 let signed=false;
 await context.route(publicBackendConfig.url+'/**',async route=>{
  const request=route.request(),url=new URL(request.url()),table=url.pathname.split('/').at(-1);
  const reply=json=>route.fulfill({headers,json});
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(url.pathname==='/auth/v1/token'){signed=true;return reply(session);}
  if(url.pathname==='/auth/v1/logout'){signed=false;return reply({});}
  if(url.pathname==='/auth/v1/user')return signed?reply({user:confirmed,...confirmed}):route.fulfill({headers,status:401,json:{message:'Sign in required'}});
  if(!table.startsWith('forge_')&&table!=='my-orders')return route.fallback();
  if(!(signed&&request.headers().authorization==='Bearer offline-fixture')){
   errors.push('Unauthorised fixture request '+table);return route.abort();
  }
  if(table==='my-orders')return reply({orders:[{reference:'AI-010026',createdAt:'2026-11-22T12:00:00Z',totalPence:2790,status:'dispatched'},{reference:'AI-010021',createdAt:'2026-10-15T12:00:00Z',totalPence:875,status:'completed'}]});
  if(table==='forge_capabilities')return reply(['forge.projects.cloud','forge.projects.compare','forge.projects.history']);
  if(table==='forge_projects')return reply([{id:uuid(),title:deniedTitle,owner_id:other,lifecycle:'ACTIVE'},...db.projects]);
  if(table==='forge_revisions')return reply(db.revisions.filter(r=>'eq.'+r.project_id===url.searchParams.get('project_id')));
  if(table==='forge_instrument_versions')return reply(db.versions.filter(r=>'eq.'+r.revision_id===url.searchParams.get('revision_id')));
  if(table==='forge_instrument_command'){
   const {p_action,p_data}=request.postDataJSON();
   if(!['save','create'].includes(p_action)||!p_data.request_id){errors.push('Unexpected mutation');return route.abort();}
   db.operations.push(p_action);
   return reply(put(p_data));
  }
  errors.push('Unknown instrument API '+table);return route.abort();
 });
 return errors;
}
async function run(browser,width){
 const context=await browser.newContext({viewport:{width,height:width>800?1030:860},reducedMotion:'reduce'});
 const errors=await fixture(context),page=await context.newPage(),$=selector=>page.locator(selector);
 const shot=(name,fullPage=true)=>page.screenshot({path:'qa-garage/'+width+'-'+name+'.jpg',quality:92,fullPage});
 const field=key=>$('#guitar-editor [name="'+key+'"]');
 const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Account overflow at '+width);
 page.on('pageerror',e=>errors.push(e.stack));
 page.setDefaultTimeout(10000);
 try{
  let guest;
  if(width===390){
   guest=await context.newPage();guest.setDefaultTimeout(10000);
   guest.on('pageerror',e=>errors.push(e.stack));
   await guest.goto(origin+'/circuit-forge/');
   await guest.locator('#sf-save-instrument button').click();
   const authLink=guest.locator('#guitar-editor .gr-body a');
   assert.equal(await authLink.getAttribute('target'),'_blank');
   assert((await authLink.getAttribute('rel')).includes('noopener'));
   assert.equal(await authLink.getAttribute('href'),'/account/');
   assert.equal(await guest.locator('#guitar-editor input').count(),0);
   assert.deepEqual(db.operations,[]);
  }
  await page.goto(origin+'/account/');
  await $('#signin-form').waitFor();await fit();await shot('signin');
  await $('#signin-form [name=email]').fill(confirmed.email);
  await $('#signin-form [name=password]').fill('synthetic-example');
  await $('#signin-form button').click();
  await $('.gc-card').waitFor();await $('#my-orders-list a').first().waitFor();
  assert.equal(await $('#my-orders-list a').count(),2);
  assert((await $('#my-orders-list a').first().getAttribute('href')).includes('AI-010026'));
  assert.equal(await $('.gc-list button').count(),3);
  assert(!(await $('#instrument-collection').textContent()).includes(deniedTitle));await fit();
  await shot('guitars');
  if(guest){
   await guest.locator('#guitar-editor .gr-body button').click();
   await guest.locator('#guitar-editor [name=destination]').selectOption(db.projects[0].id);
   await guest.locator('#guitar-editor [name=bridge]').waitFor();
   assert.equal(await guest.locator('#guitar-editor [name=bridge]').inputValue(),'JB');
   assert.deepEqual(db.operations,[]);
  }
  await $('.gc-preview button').click();await $('#guitar-settings').waitFor();
  assert.match(await $('#guitar-settings').textContent(),/0\.022/);await fit();
  await $('.gc-preview button').click();
  if(width===320){
   await $('#instrument-collection .gc-title button').click();
   await field('starter').selectOption('strat');await field('title').fill('Lake Placid Blue');
   await field('middle').fill('Vintage 65');
   await $('#guitar-editor button[type=submit]').click();
   await page.getByRole('heading',{name:'Lake Placid Blue'}).waitFor();
   assert.deepEqual(db.operations,['create']);await fit();
  }else{
   await $('.gc-launch .gc-primary').first().click();
   await $('#sf-save-instrument button').waitFor();
   assert(!decodeURIComponent(page.url()).includes('SECRET-'));
   await $('#sf-instrument [data-field="neckToneCap"]').selectOption('0.047');
   await $('#sf-save-instrument button').click();
   await field('destination').waitFor();
   assert.equal(await field('destination').inputValue(),db.projects[0].id);
   assert.equal(await field('neck').inputValue(),'Black Winter');
   assert.equal(await field('state').inputValue(),'planned');
   await field('bridge').fill('Custom 5');
   await field('bridgeDCR').fill('14.1');
   assert(await field('neck').evaluate(n=>n.clientWidth>=135),'Pickup field too narrow');
   await shot('save',false);
   await $('#guitar-editor button[type=submit]').click();
   await $('#guitar-editor .gr-body a.gr-action').waitFor();
   const storage=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
   assert(!/SECRET-|Black Winter|Custom 5/.test(storage));
   assert(!/SECRET-|Black Winter|Custom 5/.test(decodeURIComponent(page.url())));
   assert.deepEqual(db.operations,['save']);
   assert.equal(db.versions[0].workspace.components[1].fields.measured_dcr_ohm,14100);
   assert.equal(db.revisions[0].snapshot.electronics.configuration.neckCap,'0.047');
   assert.equal(db.revisions[0].snapshot.metadata.instrument.serial,'SECRET-SERIAL');
   await page.goto(origin+'/account/');
   await $('.gc-detail details summary').click();await $('.gc-detail table').waitFor();
   assert.match(await $('.gc-detail table').innerText(),/Custom 5/);
   assert.match(await $('.gc-detail table').innerText(),/0\.047/);await fit();await shot('compare');
   await page.getByRole('button',{name:'Plan a copy'}).click();await field('title').waitFor();
   assert.equal(await field('serial').inputValue(),'');
   await $('#guitar-editor button[type=submit]').click();
   await page.getByRole('heading',{name:'Midnight copy'}).waitFor();
   assert.deepEqual(db.operations,['save','create']);
  }
  await $('#account-signout').click();await $('#signin-form').waitFor();
  if(guest)await guest.locator('#guitar-editor').waitFor({state:'detached'});
  assert.equal(await $('#instrument-collection').textContent(),'');
  assert.equal(await $('#my-orders-list').textContent(),'');
  assert.deepEqual(errors,[]);
  console.log('PASS guitar collection, orders and account isolation',width);
 }catch(error){
  await shot('failed');console.error(width,errors,await $('body').innerText().then(s=>s.slice(-1050)));throw error;
 }finally{await context.close();}
}
(async()=>{
 await unit();if(process.argv.includes('--unit'))return;
 const {chromium}=require('playwright');
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{for(const width of [1440,390,320]){try{await run(b,width);}catch(error){console.error(error);process.exitCode=1;}}}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
