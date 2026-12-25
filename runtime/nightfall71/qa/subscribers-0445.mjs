import test from 'node:test'
import assert from 'node:assert/strict'
import {dom,load,tick,deferred,src,byText} from './command-fixture-0445.mjs'
const member=(n=0,state='active')=>({id:'sample-'+n,email:'sample-'+n+'@example.invalid',state,welcome:'held',requested:'2026-12-24T23:10:00Z'})
const page=(n=1,extra={})=>({active:n,removed:0,pending:0,members:Array.from({length:n},(_,i)=>member(i)),issues:[],
 welcomeConfig:{enabled:false,offer:false,revision:0},welcomeCounts:{held:n},...extra})
const draft={id:'draft',subject:'Sample',body:'Synthetic copy',revision:1,edited:'2026-12-24T23:10:00Z'}
const news=[{title:'Sample',excerpt:'Mock',slug:'sample',id:'sample'}]
async function desk({status='authorized',pages=[page()],articles=news,http=200,token=()=>true}={}){
 const env=dom('newsletters/index.html'),{$,document,window}=env
 let exit,reads=[],unexpected=[],redirects=[],rpc=0,timers=new Map(),serial=0
 const response=(data,status=200)=>({ok:status===200,status,json:async()=>data})
 const globals={...env,location:{replace:x=>redirects.push(x),reload:()=>redirects.push('reload')},
  AbortController, setTimeout(fn,ms){timers.set(++serial,{fn,ms});return serial},clearTimeout(id){timers.delete(id)},
  fetch:async(url,opts)=>{
   if(url==='https://fixture.invalid/rest/v1/rpc/public_news'){rpc++;return response(articles,http)}
   const payload=JSON.parse(opts.body)
   if(url!=='https://fixture.invalid/functions/v1/apparition-newsletter'||payload.action!=='desk'){
    unexpected.push(payload.action);throw Error('Read only')
   }
   reads.push({payload,opts})
   const item=await pages.shift()
   if(typeof item==='number')return response(null,item)
   return response(item)
  }}
 const auth={restore:async()=>({status}),accessToken:token,signOut:async()=>{}}
 await load('newsletters/app.mjs',globals,{'../admin-auth.mjs':{createAdminAuth:()=>auth},
  '../application.mjs':{mountAdminShell:(d,b)=>{exit=b;d.body.append(b)}},
  '../../backend/public-config.mjs':{publicBackendConfig:{url:'https://fixture.invalid'}}})
 await tick()
 return {...env,exit,reads,unexpected,redirects,timers,get rpc(){return rpc},submit:()=>$('find').fire('submit'),
  expire:async()=>{const jobs=[...timers.values()];assert.ok(jobs.length);for(const {fn,ms} of jobs){assert.ok(ms>0&&ms<=30000);fn()}await tick()},
  safe:()=>{assert.deepEqual(unexpected,[]);assert.equal($('review').open||false,false)}}
}
test('newsletter route has a gated main, responsive controls, live status, dialog and full audience caveat',()=>{
 const html=src('newsletters/index.html')
 for(const s of ['src="app.mjs?', 'main class="admin-main" hidden','role="status" id="message"','<dialog id="review"','full confirmed audience','@media(max-width:760px)','overflow-wrap:anywhere','minmax(0,1fr)','width:min(90vw,570px)'])assert.ok(html.includes(s),s)
})
test('denied session leaves shell private with zero reads',async()=>{
 const d=await desk({status:'signed-out'});assert.ok(d.document.querySelector('main').hidden);assert.equal(d.reads.length+d.rpc,0);d.safe()
})
test('loading is explicit, prevents double submit and removes old actions',async()=>{
 const wait=deferred(),d=await desk({pages:[page(),wait.promise]}),{$}=d
 d.submit();d.submit();await tick()
 assert.equal(d.reads.length,2);assert.match($('updated').textContent,/Refreshing/)
 assert.ok($('find').elements.every(x=>x.disabled));assert.ok($('more').disabled&&$('prev').disabled)
 assert.equal($('members').textContent,'');assert.equal($('welcome-switch').textContent,'')
 wait.resolve(page(0));await tick();assert.match($('members').textContent,/No matching/);d.safe()
})
test('monitoring labels, literal text, withheld actions, empty sends and disabled welcome state',async()=>{
 const d=await desk({pages:[page(0,{members:[member(1,'removed'),member(2,'pending'),{...member(3),email:'<sample>',welcome:'unknown'}]})]}),{$}=d
 assert.match($('members').textContent,/Unsubscribed.*Pending.*<sample>.*Outcome unconfirmed/)
 assert.equal($('members').querySelectorAll('button').length,2);assert.match($('issues').textContent,/No campaigns/)
 assert.match($('welcome-switch').textContent,/Off.*inactive/);assert.equal($('welcome-counts').children.length,5)
 assert.equal(d.reads[0].opts.cache,'no-store');assert.equal(d.reads[0].opts.credentials,'omit');d.safe()
})
test('status filters toggle and reset, exactly 50 rows has no next page',async()=>{
 const d=await desk({pages:[page(50),page(0),page(1)]}),{$}=d
 assert.ok($('more').disabled);$('metrics').children[1].click();await tick()
 assert.equal(d.reads.at(-1).payload.filter,'pending');assert.equal($('metrics').children[1].getAttribute('aria-pressed'),'true')
 $('metrics').children[1].click();await tick();assert.equal(d.reads.at(-1).payload.filter,'');d.safe()
})
test('typed search cannot page using an earlier search offset',async()=>{
 const d=await desk({pages:[page(51),page(1)]}),{$}=d
 $('search').value='  sample  ';$('search').fire('input');$('more').click();await tick()
 if(d.reads.length===1){d.submit();await tick()}
 assert.deepEqual(d.reads[1].payload,{action:'desk',filter:'',search:'sample',offset:0});d.safe()
})
test('submitting while next page is loading cannot relabel rows as page one',async()=>{
 const wait=deferred(),d=await desk({pages:[page(51),wait.promise,page(1)]}),{$}=d
 $('more').click();$('more').click();await tick();d.submit();wait.resolve(page(2));await tick()
 assert.equal(d.reads.length,2);assert.equal(d.reads[1].payload.offset,50)
 assert.match($('range').textContent,/51–52/);$('prev').click();await tick();assert.equal(d.reads[2].payload.offset,0);d.safe()
})
test('failed page retries the same read, keeps draft, no stale controls',async()=>{
 const d=await desk({pages:[page(51),503,page(1)]}),{$}=d
 $('subject').value='Keep';$('more').click();await tick()
 assert.match($('updated').textContent,/unavailable/);assert.ok($('welcome-log').hidden)
 const retry=byText(d.document,'Retry');assert.ok(retry);retry.click();retry.click();await tick()
 assert.equal(d.reads.length,3);assert.deepEqual(d.reads[1].payload,d.reads[2].payload)
 assert.equal($('subject').value,'Keep');assert.match($('range').textContent,/51–51/);d.safe()
})
for(const [key,invalid] of Object.entries({negative:{active:-1},missing:{members:null},member:{members:[null]},address:{members:[{}]},issue:{issues:[draft,null]}})){
 test('unusable '+key+' response leaves no partial content or action',async()=>{
  const d=await desk({pages:[page(1,invalid)]}),{$}=d
  assert.match($('updated').textContent,/unavailable/);assert.ok($('welcome-log').hidden)
  for(const id of ['members','metrics','issues','range','welcome-switch'])assert.equal($(id).textContent,'')
  assert.ok($('more').disabled);d.safe()
 })
}
test('invalid optional welcome configuration and counts are withheld',async()=>{
 const d=await desk({pages:[page(1,{welcomeConfig:{enabled:true},welcomeCounts:[]})]})
 assert.ok(d.$('welcome-log').hidden);assert.match(d.$('range').textContent,/1–1/);d.safe()
})
test('timeout on a stalled desk read releases controls, ignores late result and allows retry',async()=>{
 const wait=deferred(),d=await desk({pages:[wait.promise,page(0)]}),{$}=d
 await d.expire();assert.ok(d.reads[0].opts.signal.aborted);assert.equal(d.reads.length,1)
 assert.equal($('search').disabled,false);d.submit();await tick();wait.resolve(page(5));await tick()
 assert.match($('members').textContent,/No matching/);assert.equal(d.timers.size,0);d.safe()
})
test('stalled token read times out without issuing a late desk request',async()=>{
 const wait=deferred(),d=await desk({token:()=>wait.promise});await d.expire();wait.resolve(true);await tick()
 assert.equal(d.reads.length,0);assert.match(d.$('updated').textContent,/unavailable/);d.safe()
})
for(const status of [401,403])test('denied desk '+status+' closes workspace and skips import',async()=>{
 const d=await desk({pages:[status]});assert.deepEqual(d.redirects,['/admin/']);assert.ok(d.document.querySelector('main').hidden)
 assert.equal(d.rpc,0);d.safe()
})
for(const mode of ['sign out','storage clear','session removed','page restored'])test(mode+' conceals and rejects delayed data',async()=>{
 const wait=deferred(),d=await desk({pages:[wait.promise]}),{$}=d
 if(mode==='sign out')d.exit.click()
 else if(mode==='page restored')d.window.dispatchEvent({type:'pageshow',persisted:true})
 else d.window.dispatchEvent({type:'storage',key:mode==='storage clear'?null:'apparition.admin.supabase-session.v1',newValue:null})
 wait.resolve(page(3));await tick();d.submit();await tick()
 assert.ok(d.document.querySelector('main').hidden);assert.equal($('members').textContent,'')
 assert.equal(d.reads.length,1);assert.equal(d.rpc,0);assert.equal(d.redirects.length,1);d.safe()
})
for(const [label,articles,http] of [['empty',[],200],['malformed',[null],200],['HTTP error',news,503]]){
 test('news import stays disabled on '+label+' after a subsequent refresh',async()=>{
  const d=await desk({articles,http,pages:[page(),page()]});d.submit();await tick()
  assert.ok(d.$('import').disabled);assert.equal(d.$('import').children.length,1);d.safe()
 })
}
test('delayed news import waits for valid data then only updates editor preview',async()=>{
 const wait=deferred(),d=await desk({articles:wait.promise}),{$}=d
 assert.ok($('import').disabled);wait.resolve(news);await tick();assert.equal($('import').disabled,false)
 $('import').value='sample';$('import').fire('change');assert.equal($('headline').textContent,'Sample')
 assert.match($('copy').textContent,/Mock/);d.safe()
})
test('draft edit keeps focus, zero confirmed prevents review, cancel closes without a write',async()=>{
 const d=await desk({pages:[page(0,{issues:[draft]})]}),{$}=d
 assert.ok(byText($('issues'),'Review & send').disabled);byText($('issues'),'Edit').click();await tick()
 assert.equal(d.document.activeElement,$('subject'));assert.equal($('subject').value,'Sample')
 byText($('issues'),'Discard').click();await tick();assert.ok($('review').open)
 $('review').close('cancel');await tick();assert.equal($('subject').value,'Sample');d.safe()
})
test('welcome confirmation cannot accept a wrong phrase, cancel leaves everything off',async()=>{
 const d=await desk(),{$}=d
 byText($('welcome-switch'),'Enable welcome emails').click();await tick()
 assert.ok($('review').open);$('phrase').value='no';$('phrase').fire('input');assert.ok($('approve').disabled)
 $('review').close('cancel');await tick();assert.equal(d.reads.length,1);assert.match($('welcome-switch').textContent,/Off/);d.safe()
})
test('stalled public news read leaves desk usable and ignores a late list',async()=>{
 const wait=deferred(),d=await desk({articles:wait.promise});await d.expire();wait.resolve(news);await tick()
 assert.ok(d.$('import').disabled);assert.equal(d.$('import').children.length,1)
 assert.ok(!d.$('search').disabled);d.safe()
})
test('review locks competing controls and restores original disabled states on cancel',async()=>{
 const d=await desk({pages:[page(0,{issues:[draft]})]}),{$}=d
 byText($('issues'),'Discard').click();await tick()
 for(const id of ['subject','body','clear','import'])assert.ok($(id).disabled,id)
 $('review').close('cancel');await tick()
 for(const id of ['subject','body','clear','import'])assert.equal($(id).disabled,false,id)
 assert.ok(byText($('issues'),'Review & send').disabled);d.safe()
})
test('old, detached metric does not initiate a second query',async()=>{
 const d=await desk({pages:[page(),page(),page()]}),metric=d.$('metrics').children[0]
 metric.click();await tick();metric.click();await tick();assert.equal(d.reads.length,2);d.safe()
})
test('storage clear after display removes private content including editor and review',async()=>{
 const d=await desk({pages:[page(1,{issues:[draft]})]}),{$}=d
 byText($('issues'),'Edit').click();await tick();byText($('members'),'Unsubscribe').click();await tick()
 d.window.dispatchEvent({type:'storage',key:null,newValue:null});await tick()
 for(const id of ['members','metrics','issues','summary','copy','headline'])assert.equal($(id).textContent,'',id)
 assert.equal($('body').value,'');assert.ok(d.document.querySelector('main').hidden);d.safe()
})
test('unsent search is distinguished from results and restoring the term re-enables paging',async()=>{
 const d=await desk({pages:[page(51),page(2)]}),{$}=d
 $('search').value='sample';$('search').fire('input')
 assert.ok($('prev').disabled&&$('more').disabled);assert.match($('range').textContent,/Refresh/)
 $('search').value=' ';$('search').fire('input')
 assert.ok(!$('more').disabled&&$('prev').disabled);assert.match($('range').textContent,/1–50/)
 $('more').click();await tick();assert.match($('range').textContent,/51–52/);d.safe()
})
test('cancelled dialog restores keyboard focus when the initiating button remains',async()=>{
 const d=await desk(),{$}=d,stop=byText($('members'),'Unsubscribe')
 stop.focus();stop.click();await tick();assert.ok($('review').open)
 // A disabled triggering control cannot regain focus on native dialog close.
 if(stop.disabled)d.document.body.focus()
 $('review').close('cancel');await tick();assert.ok(d.document.activeElement===stop);d.safe()
})
test('sign out aborts an outstanding desk read and never auto-retries',async()=>{
 const wait=deferred(),d=await desk({pages:[wait.promise]})
 d.exit.click();await tick();assert.ok(d.reads[0].opts.signal?.aborted)
 wait.resolve(page());await tick();assert.equal(d.reads.length,1);d.safe()
})
test('changing the search before retry resets the old page',async()=>{
 const d=await desk({pages:[page(51),500,page(1)]}),{$}=d
 $('more').click();await tick();$('search').value='new';$('search').fire('input')
 const retry=byText(d.document,'Retry');assert.ok(retry);retry.click();await tick()
 assert.equal(d.reads[2].payload.search,'new');assert.equal(d.reads[2].payload.offset,0);d.safe()
})
test('empty final page allows return to previous results',async()=>{
 const d=await desk({pages:[page(51),page(0),page(2)]}),{$}=d
 $('more').click();await tick();assert.match($('members').textContent,/previous page/)
 assert.ok(!$('prev').disabled&&$('more').disabled);$('prev').click();await tick()
 assert.match($('range').textContent,/1–2/);d.safe()
})
test('late import response cannot unlock the editor during review',async()=>{
 const wait=deferred(),d=await desk({articles:wait.promise}),{$}=d
 byText($('members'),'Unsubscribe').click();await tick();wait.resolve(news);await tick()
 assert.ok($('import').disabled);$('review').close('cancel');await tick()
 assert.ok(!$('import').disabled);d.safe()
})
test('unrelated storage updates leave authorised monitoring intact',async()=>{
 const d=await desk()
 for(const [key,newValue] of [['unrelated',null],['apparition.admin.supabase-session.v1','renewed']])
  d.window.dispatchEvent({type:'storage',key,newValue})
 assert.equal(d.redirects.length,0);assert.ok(!d.document.querySelector('main').hidden);d.safe()
})
test('started synthetic issue displays waiting and uncertain counts, no automatic resume',async()=>{
 const issue={...draft,started:draft.edited,stats:{accepted:4,waiting:3,failed:2,skipped:1,unknown:5}}
 const d=await desk({pages:[page(1,{issues:[issue]})]}),{$}=d
 assert.match($('issues').textContent,/4 accepted.*3 waiting.*1 skipped.*2 failed.*5 uncertain/)
 assert.ok(byText($('issues'),'Resume'));assert.equal(byText($('issues'),'Edit'),undefined)
 assert.equal(d.reads.length,1);d.safe()
})
test('missing access token does not attempt the desk or public import',async()=>{
 const d=await desk({token:()=>null});assert.deepEqual(d.redirects,['/admin/'])
 assert.ok(d.document.querySelector('main').hidden);assert.equal(d.reads.length+d.rpc,0);d.safe()
})
test('a non-actionable subscriber remains readable when its identifier is absent',async()=>{
 const d=await desk({pages:[page(1,{members:[{...member(1),id:null},{...member(2,'removed'),id:null}]})]}),{$}=d
 assert.match($('members').textContent,/Confirmed.*Unsubscribed/);assert.equal($('members').querySelectorAll('button').length,0);d.safe()
})
test('optional welcome totals remain visible without management rights',async()=>{
 const d=await desk({pages:[page(0,{welcomeConfig:null,welcomeCounts:{failed:2,unknown:1}})]}),{$}=d
 assert.ok(!$('welcome-log').hidden&&$('welcome-switch').hidden)
 assert.match($('welcome-counts').textContent,/2Failed.*1Outcome unconfirmed/)
 assert.equal($('welcome-switch').querySelectorAll('button').length,0);d.safe()
})
test('unrecognised states never receive an unsubscribe control',async()=>{
 const d=await desk({pages:[page(0,{members:[member(0,'other')]})]})
 assert.match(d.$('members').textContent,/Status unavailable/);assert.equal(d.$('members').querySelectorAll('button').length,0);d.safe()
})
