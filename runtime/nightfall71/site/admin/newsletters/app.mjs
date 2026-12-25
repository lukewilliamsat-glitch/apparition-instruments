import {createAdminAuth} from '../admin-auth.mjs'
import {mountAdminShell} from '../application.mjs'
import {publicBackendConfig as config} from '../../backend/public-config.mjs'
const auth=createAdminAuth(), $=id=>document.getElementById(id)
let editing={},offset=0,busy=false,paused=false,news=[],closed=false,lastSearch='',lastFilter=''
const reads=new Set()
let rangeText='',hasMore=false
const message=s=>{if(!closed)$('message').textContent=s}
const date=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'})
function el(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
function updatePager(){
 const changed=$('search').value.trim()!==lastSearch
 $('prev').disabled=changed||!offset
 $('more').disabled=changed||!hasMore
 $('range').textContent=changed?'Refresh to apply search':rangeText
}
function clearResults(){
 rangeText='';hasMore=false
 $('prev').disabled=$('more').disabled=true
 $('welcome-log').hidden=true
 for(const id of ['metrics','members','issues','welcome-switch','welcome-counts','range','updated'])$(id).replaceChildren()
}
function conceal(){
 closed=paused=true
 for(const read of reads)read.abort()
 document.querySelector('main').hidden=true
 if($('review').open)$('review').close('cancel')
 clearResults()
 for(const id of ['subject','body','phrase','search'])$(id).value=''
 for(const id of ['headline','copy','question','summary','message'])$(id).replaceChildren()
 editing={};news=[]
}
// Bound only reads. Never time out or replay a command that may have taken effect.
async function boundedRead(read){
 const controller=new AbortController()
 reads.add(controller)
 let timer
 const limit=new Promise((_,reject)=>{
  timer=setTimeout(()=>{controller.abort();reject(Error())},15000)
 })
 try{return await Promise.race([read(controller.signal),limit])}
 finally{clearTimeout(timer);reads.delete(controller)}
}
async function api(action,data={},signal){
 if(closed)throw Error()
 const token=await auth.accessToken({signal})
 if(closed||signal?.aborted)throw Error()
 if(!token){conceal();location.replace('/admin/');throw Error()}
 const res=await fetch(config.url+'/functions/v1/apparition-newsletter',{method:'POST',cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal})
 if(closed||signal?.aborted)throw Error()
 if([401,403].includes(res.status)){conceal();location.replace('/admin/');throw Error()}
 if(!res.ok)throw Error()
 const result=await res.json()
 if(closed||signal?.aborted)throw Error()
 return result
}
async function run(fn){
 if(busy||closed)return
 busy=true;message('Working…')
 const focus=document.activeElement
 const fields=[...$('find').elements,...$('editor').elements,...document.querySelectorAll('#issues button,#metrics button,#members button,#welcome-switch button')].filter(x=>!x.disabled)
 for(const field of fields)field.disabled=true
 $('import').disabled=true
 try{await fn();if($('message').textContent==='Working…')message('')}
 catch{message('Request interrupted or records changed. Refresh the list to check status before continuing.')}
 finally{
  busy=false
  if(!closed){
   for(const field of fields)if(field.isConnected)field.disabled=false
   $('import').disabled=!news.length
   if(document.activeElement===document.body&&fields.includes(focus)&&focus.isConnected)focus.focus({preventScroll:true})
  }
 }
}
function button(text,fn){
 const b=el('button',text);b.type='button'
 b.onclick=()=>{if(b.isConnected&&!b.disabled)return run(fn)}
 return b
}
function review(title,detail,phrase=''){
 const d=$('review');$('question').textContent=title;$('summary').textContent=detail+(phrase?'\n\nType '+phrase+' to confirm.':'')
 $('check').hidden=!phrase;$('phrase').value='';$('approve').disabled=!!phrase
 $('phrase').oninput=()=>$('approve').disabled=$('phrase').value!==phrase
 d.returnValue='';d.showModal()
 return new Promise(resolve=>d.onclose=()=>resolve(d.returnValue==='yes'&&$('phrase').value===phrase))
}
function preview(){
 $('headline').textContent=$('subject').value||'Your subject'
 $('copy').textContent=$('body').value||'Write a message or import a news post.'
}
function edit(i={}){
 editing=i.id?{id:i.id,revision:i.revision}:{}
 $('subject').value=i.subject||'';$('body').value=i.body||'';preview()
}
async function dispatch(i,d){
 if(!i.started){
  if(!await review('Send to '+d.active+' confirmed subscribers?',i.subject+'\n\n'+i.body,'SEND '+d.active))return
  await api('launch',{id:i.id,revision:i.revision,count:d.active,audience:d.audience})
  if(editing.id===i.id)edit()
 }else if(!await review('Resume sending?',i.subject+' · '+i.stats.waiting+' remaining','RESUME'))return
 paused=false
 let n=0
 while(!paused){
  message('Sending · '+n+' processed this session. ')
  const pause=el('button','Pause');pause.onclick=()=>{paused=true;message('Pausing after the current email…')};$('message').append(pause)
  const r=await api('next',{id:i.id})
  if(r.done)break
  n++
  if(r.result!=='accepted'){paused=true;break}
  await new Promise(resolve=>setTimeout(resolve,1000))
 }
 await refresh()
 message(paused?'Paused. Check campaign counts before resuming.':'Queue processed. Check the results below.')
}
const statuses={active:'Confirmed',pending:'Pending',removed:'Unsubscribed'}
const outcomes={accepted:'Accepted',held:'Held',failed:'Failed',unknown:'Outcome unconfirmed',skipped:'Skipped'}
const validCount=value=>Number.isSafeInteger(value)&&value>=0
function metric(value,state,filter){
 const b=button(statuses[state],async()=>{
  $('filter').value=filter===state?'':state
  offset=0
  await refresh()
 })
 b.prepend(el('strong',value))
 b.setAttribute('aria-pressed',String(state===filter))
 return b
}
function welcomePanel(d){
 const totals=$('welcome-counts'),controls=$('welcome-switch'),cfg=d.welcomeConfig
 const counts=d.welcomeCounts
 controls.replaceChildren()
 totals.replaceChildren()
 const canManage=typeof cfg?.enabled==='boolean'&&validCount(cfg.revision)&&typeof cfg.offer==='boolean'
 const canReport=counts&&typeof counts==='object'&&!Array.isArray(counts)&&Object.values(counts).every(validCount)
 $('welcome-switch').hidden=!canManage
 $('welcome-results').hidden=!canReport
 $('welcome-log').hidden=!canManage&&!canReport
 if(canReport){
  for(const [key,label] of Object.entries(outcomes)){
   const item=el('li',label)
   item.prepend(el('strong',counts[key]??0))
   item.dataset.outcome=key
   totals.append(item)
  }
 }
 if(!canManage)return
 const enabled=cfg.enabled
 const state=el('p',enabled?'On for future confirmations':'Off for future confirmations')
 state.prepend(el('strong','Welcome email · '))
 const offer=el('p',cfg.offer?'APPARITION10 is live. Welcome emails can include the offer.':'APPARITION10 is inactive. Welcome emails won’t mention the discount.')
 offer.className='note'
 const change=button(enabled?'Pause welcome emails':'Enable welcome emails',async()=>{
  const summary=(enabled?'Future subscribers will still receive the confirmation link. Their welcome email will be held.':'Only future newsletter confirmations will trigger a welcome email. APPARITION10 is included only when the offer is live.')+
   '\n\nNo message will be sent to the existing list. This does not change the discount campaign or trigger a test send.'
  if(!await review(change.textContent+'?',summary,enabled?'':'ENABLE'))return
  change.disabled=true
  let acknowledged=false
  try{
   await api('welcome_config',{enabled:!enabled,revision:cfg.revision})
   acknowledged=true
  }catch{/* A concurrent change or timeout must be resolved with a fresh read. */}
  const current=await refresh()
  if(!acknowledged||current?.welcomeConfig?.enabled!==!enabled){
   message('Change unconfirmed. Check the latest welcome email setting before trying again.')
   return
  }
  message(enabled?'Welcome emails paused.':'Welcome emails enabled for future confirmations.')
 })
 if(!enabled)change.className='gold'
 controls.append(state,offer,change)
}
function subscriber(m){
 const row=el('article',''),info=el('div',m.email)
 row.dataset.state=m.state
 const label=el('span',statuses[m.state]||'Status unavailable')
 label.className='state'
 const history=[]
 if(m.requested)history.push('Requested '+date(m.requested))
 if(m.confirmed)history.push('Confirmed '+date(m.confirmed))
 if(m.withdrawn)history.push('Withdrawn '+date(m.withdrawn))
 info.append(document.createElement('br'),label,el('span',history.join(' · ')))
 if(Object.hasOwn(outcomes,m.welcome)){
  const line=el('span','Welcome email · '+outcomes[m.welcome])
  line.dataset.outcome=m.welcome
  info.append(line)
 }
 row.append(info)
 if(m.id&&(m.state==='active'||m.state==='pending')){
  const stop=button('Unsubscribe',async()=>{
   if(await review('Unsubscribe this address?',m.email)){
    await api('remove',{id:m.id})
    await refresh()
   }
  })
  row.append(stop)
 }
 return row
}
async function refresh(){
 if(closed)throw Error()
 const filter=$('filter').value,search=$('search').value.trim()
 if(search!==lastSearch||filter!==lastFilter)offset=0
 lastSearch=search;lastFilter=filter
 clearResults()
 $('updated').textContent='Refreshing…'
 $('members').setAttribute('aria-busy','true')
 try{
  const d=await boundedRead(signal=>api('desk',{offset,search,filter},signal))
  if(closed)throw Error()
  if(!Array.isArray(d.members)||!Array.isArray(d.issues)||!Object.keys(statuses).every(k=>validCount(d[k])))throw Error()
  if(d.members.some(m=>typeof m?.email!=='string'||!m.email.trim())||
     d.issues.some(i=>!i?.id||typeof i.subject!=='string'))throw Error()
  showDesk(d,filter)
  return d
 }catch{
  if(!closed){
   clearResults()
   $('updated').append('Subscriber data unavailable. ',button('Retry',refresh))
   updatePager()
  }
  throw Error()
 }finally{$('members').removeAttribute('aria-busy')}
}
function showDesk(d,filter){
 $('metrics').replaceChildren(...Object.keys(statuses).map(k=>metric(d[k],k,filter)))
 hasMore=d.members.length>50
 const shown=d.members.slice(0,50)
 $('members').replaceChildren(...(shown.length?shown.map(subscriber):[offset?'No more results. Return to the previous page.':'No matching subscribers.']))
 $('members').scrollTop=0
 rangeText=shown.length?'Showing '+(offset+1)+'–'+(offset+shown.length):'No results'
 updatePager()
 $('updated').textContent='Updated '+date(Date.now())+' · London time'
 welcomePanel(d)
 $('issues').replaceChildren(d.issues.length?'':'No campaigns yet.')
 for(const i of d.issues){
  const row=el('article',''),info=el('div',i.subject),s=i.stats||{}
  info.append(el('span',i.started?date(i.started)+' · '+(s.accepted||0)+' accepted · '+(s.waiting||0)+' waiting · '+(s.skipped||0)+' skipped · '+(s.failed||0)+' failed · '+(s.unknown||0)+' uncertain':'Draft · '+date(i.edited)))
  row.append(info)
  if(!i.started){
   const open=el('button','Edit');open.type='button'
   open.onclick=()=>{if(!busy&&!closed&&open.isConnected){edit(i);$('subject').focus()}}
   row.append(open,button('Discard',async()=>{if(await review('Discard draft?',i.subject)){await api('discard',{id:i.id,revision:i.revision});if(editing.id===i.id)edit();await refresh()}}))
   const b=button('Review & send',()=>dispatch(i,d));b.disabled=!d.active;row.append(b)
  }else if(s.waiting)row.append(button('Resume',()=>dispatch(i,d)))
  $('issues').append(row)
 }
}
$('editor').oninput=preview
$('editor').onsubmit=e=>{e.preventDefault();run(async()=>{
 const subject=$('subject').value.trim(),body=$('body').value.trim()
 if(!subject||!body)return message('Enter a subject and message.')
 await api('save',{...editing,subject,body});edit();await refresh();message('Draft saved. Review it under Drafts & sends.')
})}
$('clear').onclick=()=>{if(!busy&&!closed)edit()}
const firstPage=()=>run(()=>{offset=0;return refresh()})
$('find').onsubmit=e=>{e.preventDefault();firstPage()}
$('reset').onclick=()=>run(()=>{$('search').value='';$('filter').value='';offset=0;return refresh()})
$('filter').onchange=firstPage
$('search').oninput=()=>{if(!busy&&!closed)updatePager()}
$('prev').onclick=()=>run(async()=>{offset=Math.max(0,offset-50);await refresh()})
$('more').onclick=()=>run(async()=>{offset+=50;await refresh()})
$('import').disabled=true
$('import').onchange=e=>{
 if(busy||closed)return
 const post=news.find(p=>p.id===e.target.value)
 if(post)edit({subject:post.title,body:(post.body||post.excerpt)+'\n\nhttps://apparitioninstruments.co.uk/news/'+post.slug+'/'})
 e.target.value=''
}
async function start(){
 if((await auth.restore()).status!=='authorized')return
 const out=el('button','Sign out')
 out.onclick=async()=>{conceal();try{await auth.signOut()}finally{location.replace('/admin/')}}
 mountAdminShell(document,out);$('gate').hidden=true;document.querySelector('main').hidden=false
 addEventListener('storage',e=>{if(e.key===null||(e.key?.includes('apparition.admin')&&!e.newValue)){conceal();location.reload()}})
 addEventListener('pageshow',e=>{if(e.persisted){conceal();location.reload()}})
 preview();await run(refresh)
 if(closed)return
 try{
  const posts=await boundedRead(async signal=>{
   const res=await fetch(config.url+'/rest/v1/rpc/public_news',{headers:{apikey:config.publishableKey},signal})
   if(!res.ok)throw Error()
   return res.json()
  })
  if(closed||!Array.isArray(posts))return
  news=posts.filter(p=>p?.id&&typeof p.title==='string'&&p.slug&&(p.body||p.excerpt))
  for(const item of news)$('import').add(new Option(item.title,item.id))
  $('import').disabled=busy||!news.length
 }catch{$('import').disabled=true}
}
start().catch(()=>$('gate').append(' · Unable to verify session.'))
