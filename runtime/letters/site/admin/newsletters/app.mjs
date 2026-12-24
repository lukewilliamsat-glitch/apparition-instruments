import {createAdminAuth} from '../admin-auth.mjs'
import {mountAdminShell} from '../application.mjs'
import {publicBackendConfig as config} from '../../backend/public-config.mjs'
const auth=createAdminAuth(), $=id=>document.getElementById(id), message=s=>$('message').textContent=s
let editing={},offset=0,busy=false,paused=false,news=[]
const date=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'})
function el(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
async function api(action,data={}){
 const token=await auth.accessToken()
 if(!token)location.replace('/admin/')
 const res=await fetch(config.url+'/functions/v1/apparition-newsletter',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...data})})
 if([401,403].includes(res.status))location.replace('/admin/')
 if(!res.ok)throw Error()
 return res.json()
}
async function run(fn){
 if(busy)return
 busy=true;message('Working…')
 try{await fn();if($('message').textContent==='Working…')message('')}
 catch{message('Request interrupted or records changed. Refresh the list to check status before continuing.')}
 finally{busy=false}
}
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=()=>run(fn);return b}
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
async function refresh(){
 const d=await api('desk',{offset,search:$('search').value.trim(),filter:$('filter').value})
 $('metrics').replaceChildren(...[['Confirmed',d.active],['Pending',d.pending],['Unsubscribed',d.removed]].map(([title,v])=>{const x=el('div',title);x.prepend(el('strong',v));return x}))
 $('prev').disabled=!offset;$('more').disabled=d.members.length<=50
 $('members').replaceChildren(d.members.length?'':'No matching subscribers.')
 for(const m of d.members.slice(0,50)){
  const row=el('article',''),info=el('div',m.email)
  info.append(el('span',({active:'Confirmed',pending:'Requested',removed:'Unsubscribed'})[m.state]+' · '+date(m.withdrawn||m.confirmed||m.requested)))
  row.append(info)
  if(m.state!=='removed')row.append(button('Unsubscribe',async()=>{if(await review('Unsubscribe this address?',m.email)){await api('remove',{id:m.id});await refresh()}}))
  $('members').append(row)
 }
 $('issues').replaceChildren(d.issues.length?'':'No campaigns yet.')
 for(const i of d.issues){
  const row=el('article',''),info=el('div',i.subject),s=i.stats||{}
  info.append(el('span',i.started?date(i.started)+' · '+(s.accepted||0)+' accepted · '+(s.waiting||0)+' waiting · '+(s.skipped||0)+' skipped · '+(s.failed||0)+' failed · '+(s.unknown||0)+' uncertain':'Draft · '+date(i.edited)))
  row.append(info)
  if(!i.started){
   row.append(button('Edit',()=>{edit(i);$('subject').focus()}),button('Discard',async()=>{if(await review('Discard draft?',i.subject)){await api('discard',{id:i.id,revision:i.revision});if(editing.id===i.id)edit();await refresh()}}))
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
$('clear').onclick=()=>edit()
$('find').onsubmit=e=>{e.preventDefault();offset=0;run(refresh)}
$('filter').onchange=()=>{offset=0;run(refresh)}
$('prev').onclick=()=>{offset=Math.max(0,offset-50);run(refresh)}
$('more').onclick=()=>{offset+=50;run(refresh)}
$('import').onchange=e=>{
 const post=news.find(p=>p.id===e.target.value)
 if(post)edit({subject:post.title,body:(post.body||post.excerpt)+'\n\nhttps://apparitioninstruments.co.uk/news/'+post.slug+'/'})
 e.target.value=''
}
async function start(){
 if((await auth.restore()).status!=='authorized')return
 const out=el('button','Sign out')
 out.onclick=async()=>{paused=true;try{await auth.signOut()}finally{location.replace('/admin/')}}
 mountAdminShell(document,out);$('gate').hidden=true;document.querySelector('main').hidden=false
 addEventListener('storage',e=>{if(e.key?.includes('apparition.admin')&&!e.newValue)location.reload()})
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 preview();await run(refresh)
 try{
 news=await (await fetch(config.url+'/rest/v1/rpc/public_news',{headers:{apikey:config.publishableKey}})).json()
 for(const item of news)$('import').add(new Option(item.title,item.id))
 }catch{$('import').disabled=true}
}
start().catch(()=>$('gate').append(' · Unable to verify session.'))
