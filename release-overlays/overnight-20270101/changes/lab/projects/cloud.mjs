import {customer,api} from '../shelf.mjs';
import {reconcile} from './reconcile.mjs';
import {table} from '../tables.mjs';
import {esc,btn,tell,download} from '../ui.mjs';
import {valid,merge} from './model.mjs';
const request=async (identity,op,expected=null,payload=null,signal)=>{
 const row=await api('rpc/ai265_projects',identity,{operation:op,expected,payload},signal);
 if(!row||row.owner!==identity.subject||!(row.version===null&&row.projects===null||typeof row.version==='string'&&valid(row.projects)))throw Error('Check the account copy. Nothing on this device was changed.');
 return {...row,projects:row.projects??[]}
};
export const section=`<section class="box"><span class="stamp">Optional · confirmed account</span>
<h2>Sync between devices</h2><p>On one device, check your account and send a project. On the other, check again and bring it onto that device. Each transfer includes the name, setup history, pickup measurements, harness choices and notes. Photos, audio and service visits stay separate.</p>
<div class="actions">${btn('inspect','Check account')}<a href="/account/" target="_blank" rel="noopener">Sign in ↗</a></div>
<div id="private-projects"></div></section>`;
export function cloud(book,current,repaint){
 let seen=null,epoch=0,cancel=null,removeListener;
 const target=()=>document.querySelector('#private-projects');
 const local=()=>{
  const copy=JSON.stringify(book.data);
  let stored;
  try{stored=JSON.stringify(JSON.parse(localStorage.getItem('apparition.lab.projects.1')??'[]'))}catch{}
  if(copy!==stored)throw Error('Another tab changed the device projects. Reload this page before syncing.');
  return copy
 };
 function forget(){
  epoch++;seen=null;cancel?.abort();cancel=null;
  removeListener?.();removeListener=null;
  target()?.replaceChildren()
 }
 window.addEventListener('pagehide',forget);
 window.addEventListener('storage',forget);
 function guard(t){if(t!==epoch||!target())throw Error('Selection or sign-in changed. Check the account again.')}
 const cleanup=p=>({...p,service:''});
 function comparison(remote){
  const device=book.data.find(x=>x.id===remote.id);
  if(!device)return '';
  const result=reconcile(device,remote);
  return `<details ${result.merged||result.reason?'open':''}><summary>${result.status} · Compare copies</summary>
   <p>Only here · ${result.here} versions. Only in the account · ${result.there}.</p>
   ${result.diff.length?table(['Latest setting','Device','Account'],result.diff,'Saved differences'):'<p>The two latest setups match.</p>'}
   ${result.reason?'<p class="note">'+esc(result.reason)+'</p>':''}
   ${result.merged?'<p>Combine keeps this device’s name, service link and current setup. Account-only versions join the history. Send the combined project separately to update your account.</p>'+btn('combine','Combine on this device',remote.id):''}</details>`
 }
 function render(){
  const p=current(),remote=seen.projects;
  target().innerHTML=`<div class="rule"><b>${esc(seen.email)}</b> · ${remote.length} cloud projects
  ${p?`<div class="actions rule">${btn('send',(remote.some(x=>x.id===p.id)?'Replace account copy of ':'Send ')+p.name,p.id,'primary')}</div>`:''}
  ${remote.map(r=>`<div class="row"><strong>${esc(r.name)}</strong> · V${r.history.length}<p>${esc(r.history[0].label)} · ${esc(r.history[0].time.slice(0,10))}</p>
   ${comparison(r)}<div class="actions">${btn('receive',book.data.some(x=>x.id===r.id)?'Update local copy':'Bring to this device',r.id)}${btn('downloadRemote','Download account file',r.id)}${btn('forgetRemote','Remove from account',r.id)}</div></div>`).join('')}
   ${btn('hide','Hide account')}</div>`
 }
 async function inspect(){
  forget();local();const t=epoch;cancel=new AbortController();
  const user=await customer();guard(t);
  const auth=user.auth.onAuthStateChange?.((event,session)=>{
   if(t===epoch&&(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==user.subject))queueMicrotask(()=>{if(t===epoch)forget()})
  });
  removeListener=()=>auth?.data?.subscription?.unsubscribe();
  const row=await request(user,'read',null,null,cancel.signal);
  guard(t);
  if((await customer()).subject!==user.subject)throw Error('Account changed. Check again.');
  guard(t);
  seen={...row,local:local(),email:user.email};render()
 }
 async function transfer(action,id){
  const state=seen,t=epoch;if(!state)throw Error('Check the account first.');
  const remote=state.projects.find(p=>p.id===id),p=current();
  const own=book.data.find(p=>p.id===id);
  if(action==='send'&&p?.id!==id||action!=='send'&&!remote)throw Error('Select the project again.');
  const question=action==='combine'?'Keep both histories on this device? Anyone with this browser profile can see them. The account stays unchanged.':
   action==='downloadRemote'?'Download this private account project, including setup history and notes?':
   action==='send'?`Send “${p.name}” including its notes to ${state.email}?${remote?' This replaces that project’s account history.':''}`:
   action==='receive'?`Copy “${remote.name}” to this browser?${own?' This replaces the local history. Export it first if you need to keep it.':''} Anyone with this browser profile can see it.`:
   `Delete “${remote.name}” from ${state.email}? Local copies stay on devices.`;
  if(!confirm(question))return;
  const user=await customer();guard(t);
  if(seen!==state||user.subject!==state.owner||local()!==state.local)throw Error('Account or device copy changed. Check again.');
  seen=null;target().replaceChildren();
  if(['receive','combine','downloadRemote'].includes(action)){
   const fresh=await request(user,'read',null,null,cancel.signal);
   guard(t);
   if(fresh.version!==state.version||(await customer()).subject!==state.owner)throw Error('The account copy changed. Check again.');
   guard(t);if(local()!==state.local)throw Error('Device copy changed. Check again.');
   if(action==='downloadRemote'){
    download('Apparition-account-project.json',JSON.stringify({format:'apparition-project-1',project:cleanup(remote)},null,2));
    forget();tell('Account file prepared. Keep it private.');return
   }
   if(action==='combine'){
    const result=reconcile(own,remote);
    if(!result.merged)throw Error(result.reason||'Check the two copies again.');
    book.save(merge(book.data,result.merged));repaint(id);tell('Both histories saved locally. Review, then send to update the account.');return
   }
   book.save(merge(book.data,{...remote,service:own?.service||''}));repaint(id);tell('Project copied to this device.');return
  }
  const rows=action==='send'?merge(state.projects,cleanup(p)):state.projects.filter(r=>r.id!==id);
  await request(user,rows.length?'put':'remove',state.version,rows.length?rows:null,cancel.signal);
  guard(t);forget();tell(action==='send'?'Account project saved. Check the account on your other device.':'Project removed from the account.')
 }
 return {forget,handlers:{inspect,combine:id=>transfer('combine',id),downloadRemote:id=>transfer('downloadRemote',id),send:id=>transfer('send',id),receive:id=>transfer('receive',id),forgetRemote:id=>transfer('forgetRemote',id),hide:forget}}
}
