// Exercise the shipped forms with a synthetic inbox and in-memory RPC state.
// The browser has no network access. Unexpected requests fail the test.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve('static'),host='https://herald.test'
const ticket='00000000-0000-4000-8000-000000000123'
const email='guitar@example.test'
const consent='I’d like workshop news, product releases and offers by email from Apparition Instruments Ltd.'
const modules={
 '/backend/public-config.mjs':"export const publicBackendConfig={url:'"+host+"',publishableKey:'fixture'}",
 '/operations/public.mjs':'export function bootOperations(){}',
 '/admin/admin-auth.mjs':"export const createAdminAuth=()=>({restore:async()=>({status:'authorized'}),accessToken:async()=> 'admin-fixture'})"
}
const review=process.env.HERALD_REVIEW_DIR
if(review)fs.mkdirSync(review,{recursive:true})
const stamp='2026-10-25T01:10:00Z'
async function exercise(browser,width){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',locale:'en-GB'})
 context.setDefaultTimeout(8000)
 const calls=[],errors=[],members=[
  {id:1,email,state:'active',requested:stamp,confirmed:stamp,welcome:'accepted'},
  {id:2,email:'pending@example.test',state:'pending',requested:stamp,welcome:null},
  {id:3,email:'stopped@example.test',state:'removed',requested:stamp,confirmed:stamp,withdrawn:stamp,welcome:'unknown'}
 ]
 let offer=false,valid=true,legacy=false,fail=false,stale=false,checks=0
 let config={enabled:false,revision:0,offer:false}
 const counts={accepted:1,held:0,skipped:0,failed:0,unknown:1}
 const issue={id:'fixture-issue',subject:'From the bench',body:'A wiring guide',edited:stamp,revision:1}
 await context.route('**/*',async route=>{
  const request=route.request(),u=new URL(request.url()),name=u.pathname,method=request.method(),headers=request.headers()
  const reject=()=>{errors.push(method+' '+name);return route.abort()}
  const reply=(body,status=200)=>route.fulfill({body:JSON.stringify(body),contentType:'application/json',status})
  if(u.origin==='https://fonts.googleapis.com'&&method==='GET'&&name==='/css2'&&!headers.referer?.includes(ticket)&&!u.href.includes(ticket))return route.fulfill({contentType:'text/css',body:'/* Offline font fixture */'})
  if(u.origin!==host||u.href.includes(ticket)||u.href.includes('example.test')||headers.referer?.includes(ticket))return reject()
  if(name==='/rest/v1/rpc/welcome_offer_available'){
   if(method!=='POST'||request.postData()!=='{}'||headers.authorization)return reject()
   checks++
   return offer==='offline'?reply({},503):reply(offer)
  }
  if(name==='/rest/v1/rpc/public_news'&&method==='GET')return reply([])
  if(name==='/functions/v1/apparition-newsletter'){
   if(method!=='POST'||headers.apikey!=='fixture')return reject()
   const data=request.postDataJSON()
   calls.push(data)
   if(['confirm','join','stop'].includes(data.action)){
    if(headers.authorization||headers.referer)return reject()
    return fail?reply({},409):reply({ok:valid})
   }
   if(headers.authorization!=='Bearer admin-fixture')return reject()
   if(data.action==='desk'){
    if(fail)return reply({},503)
    const rows=members.filter(m=>(!data.filter||m.state===data.filter)&&m.email.includes(data.search))
    return reply({active:1,pending:1,removed:1,members:rows.slice(data.offset,data.offset+51),audience:'snapshot',issues:[issue],
     ...legacy?{}:{welcomeConfig:config,welcomeCounts:counts}})
   }
   if(data.action==='welcome_config'){
    if(legacy||data.revision!==config.revision||typeof data.enabled!=='boolean')return reject()
    if(stale){config.revision++;return reply({},409)}
    config={enabled:data.enabled,revision:config.revision+1,offer:false}
    return reply({ok:true})
   }
   return reject()
  }
  if(method!=='GET')return reject()
  if(Object.hasOwn(modules,name))return route.fulfill({contentType:'text/javascript',body:modules[name]})
  const file=path.resolve(root,'.'+name+(name.endsWith('/')?'index.html':''))
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return reject()
  return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined})
 })
 const page=await context.newPage()
 page.on('pageerror',e=>errors.push(e.message))
 const by=id=>page.locator('#'+id)
 const button=name=>page.getByRole('button',{name,exact:true})
 const wait=text=>page.getByText(text,{exact:false}).first().waitFor()
 const screen=async key=>{
  await page.evaluate(()=>document.fonts.ready)
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
  assert(overflow<=1,key+' overflow '+overflow+'px at '+width)
  if(review)await page.screenshot({path:path.join(review,key+'-'+width+'.jpg'),type:'jpeg',quality:88,fullPage:true})
 }
 let step=0
 const visit=async(hash='')=>{
  // A different query simulates a fresh tab for every link, never a fragment-only navigation.
  await page.goto(host+'/newsletter/?step='+(++step)+(hash?'#'+hash:''))
  if(hash){
   assert.equal(page.url(),host+'/newsletter/')
   assert.equal((await page.textContent('body')).includes(ticket),false)
   assert(await by('join-letter').isHidden())
  }
  assert(await by('offer').isHidden())
 }
 try{
  await visit()
  const agree=page.getByRole('checkbox')
  await agree.waitFor()
  assert(!await agree.isChecked())
  assert.equal((await page.locator('label.agree').textContent()).trim(),consent)
  await screen('join')
  await by('letter-email').fill(email)
  await button('Send confirmation link').click()
  assert.equal(calls.length,0)
  await agree.check()
  await by('join-letter').evaluate(f=>{f.requestSubmit();f.requestSubmit()})
  await wait('Check your inbox.')
  assert.deepEqual(calls,[{action:'join',email,company:'',consent:true}])
  assert.equal(checks,0)
  assert.equal(await by('letter-email').inputValue(),'')
  for(const invalid of ['confirm=invalid','stop=','confirm='+ticket+'&stop='+ticket,'confirm='+ticket+'&confirm='+ticket]){
   await visit(invalid)
   await wait('Check the link.')
   assert(await by('verify').isHidden())
   assert(!await by('offer').isVisible())
  }
  assert.equal(calls.length,1)
  valid=false
  await visit('confirm='+ticket)
  assert.equal(calls.length,1)
  await button('Confirm my subscription').click()
  await wait('already been used')
  assert.equal(checks,0)
  assert.equal(await by('retry').getAttribute('href'),'/newsletter/')
  valid=true;fail=true
  await visit('confirm='+ticket)
  await by('verify').click()
  await wait('couldn’t verify')
  assert(await by('verify').isEnabled())
  assert.equal(checks,0)
  fail=false
  for(const live of [false,'offline',{available:true},true]){
   offer=live
   await visit('confirm='+ticket)
   const before=calls.length,prior=checks
   if(live===true)await screen('confirm')
   const lookup=page.waitForResponse(r=>r.url().endsWith('/rpc/welcome_offer_available'))
   await by('verify').evaluate(b=>{b.click();b.click()})
   await wait('You’re subscribed.')
   await (await lookup).finished()
   assert.equal(checks,prior+1)
   assert.deepEqual(calls.slice(before),[{action:'confirm',token:ticket}])
   if(live===true){
    await wait('Shop with APPARITION10')
    assert.equal(await by('offer').locator('a').getAttribute('href'),'/?ref=welcome')
    await screen('confirmed')
   }else{
    assert(await by('offer').isHidden())
    assert(!/10%|APPARITION10/.test(await page.textContent('body')))
   }
  }
  const prior=checks,before=calls.length
  await visit('stop='+ticket)
  assert.equal(calls.length,before)
  await screen('unsubscribe')
  await button('Unsubscribe from the newsletter').click()
  await wait('You’re unsubscribed.')
  assert.deepEqual(calls.slice(before),[{action:'stop',token:ticket}])
  assert.equal(checks,prior)
  assert(await by('offer').isHidden())
  await page.goto(host+'/admin/newsletters/')
  await wait('Off for future confirmations')
  await wait('Welcome email · Accepted')
  await wait('Welcome email · Outcome unconfirmed')
  assert.equal(await by('members').locator('article').count(),3)
  assert.equal(await by('welcome-counts').locator('li').count(),5)
  await screen('desk')
  await by('metrics').locator('button').filter({hasText:'Pending'}).click()
  await wait('Showing 1–1')
  assert.equal(calls.at(-1).filter,'pending')
  assert.equal(await by('filter').inputValue(),'pending')
  await button('Clear filters').click()
  await wait('Showing 1–3')
  await by('search').fill('stopped')
  await button('Refresh').click()
  await wait('Showing 1–1')
  assert.equal(await by('members').locator('button').count(),0)
  assert.equal(calls.at(-1).search,'stopped')
  await by('body').fill('<i>Raw copy</i>')
  assert.equal(await by('copy').textContent(),'<i>Raw copy</i>')
  assert.equal(await by('copy').locator('i').count(),0)
  await button('Review & send').click()
  await wait('Send to 1 confirmed subscribers?')
  assert(await by('approve').isDisabled())
  await button('Cancel').click()
  const toggles=()=>calls.filter(x=>x.action==='welcome_config')
  const enable=button('Enable welcome emails')
  await enable.click()
  await wait('Only future newsletter confirmations')
  assert(await by('approve').isDisabled())
  await by('phrase').fill('SEND 1')
  assert(await by('approve').isDisabled())
  await button('Cancel').click()
  assert.equal(toggles().length,0)
  stale=true
  await enable.click();await by('phrase').fill('ENABLE');await by('approve').click()
  await wait('Change unconfirmed')
  assert.equal(config.enabled,false)
  assert.deepEqual(toggles(),[{action:'welcome_config',enabled:true,revision:0}])
  stale=false
  await enable.click();await by('phrase').fill('ENABLE');await by('approve').click()
  await wait('Welcome emails enabled')
  assert.deepEqual(config,{enabled:true,revision:2,offer:false})
  await button('Pause welcome emails').click()
  await by('approve').click()
  await wait('Welcome emails paused')
  assert.deepEqual(config,{enabled:false,revision:3,offer:false})
  legacy=true
  await button('Refresh').click()
  await wait('Showing 1–1')
  assert(await by('welcome-log').isHidden())
  fail=true
  await button('Refresh').click()
  await wait('Subscriber data unavailable')
  assert.equal(await by('members').locator('article').count(),0)
  assert.equal(await by('issues').locator('button').count(),0)
  assert.equal(await enable.count(),0)
  assert.equal(toggles().length,3)
  assert.deepEqual(errors,[])
  console.log('PASS HERALD III',width,'explicit opt-in, token isolation, deduplication, availability, unsubscribe, monitoring, revision checks and disabled fallback')
 }finally{await context.close()}
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||process.env.CHROME_BIN,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
 try{for(const width of [390,1440])await exercise(browser,width)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
