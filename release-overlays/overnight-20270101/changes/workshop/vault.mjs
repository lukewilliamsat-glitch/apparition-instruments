import {vaultDraft} from './vault-state.mjs?v=74a&cx=88';
function node(name,text,cls){
 const e=document.createElement(name);if(text)e.textContent=text;if(cls)e.className=cls;return e;
}
let style;
function dialogSheet(){
 if(style?.sheet)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const link=node('link');style=link;
  link.rel='stylesheet';link.href='/account/workshop.css?v=246';
  link.onload=resolve;
  link.onerror=()=>{link.remove();reject(Error('Styles unavailable'));};
  document.head.append(link);
 });
}
export function mountVault(host,instrument,tuning){
 let collect,onSave,draft,closed=false,popup,epoch=0,waiting=false,memberId=null,request=0;
 const intro=node('div'),heading=node('h2'),eyebrow=node('span','My account','rv-kicker');
 heading.append('Guitar ',node('em','Vault.'));
 const actions=node('div',null,'rv-actions'),save=node('button','Save to account'),account=node('a','Open my guitars ↗');
 save.type='button';account.href='/account/#instrument-collection';account.target='_blank';account.rel='noopener noreferrer';
 const sign=node('a','Sign in ↗'),join=node('a','Create an account ↗');
 join.href='/account/?studio=signup';sign.href='/account/';
 for(const a of [join,sign]){a.target='_blank';a.rel='noopener noreferrer'}
 function setMember(id){
  const next=typeof id==='string'&&id?id:null;
  if(next!==memberId){
   memberId=next;epoch++;request++;
   waiting=false;save.disabled=!draft||!memberId;
   popup?.dispose();popup=null;status.textContent='';
  }
  const member=!!memberId;
  save.hidden=account.hidden=!member;join.hidden=sign.hidden=member;
  hint.textContent=member?'Choose what to include. Your photos stay in this browser.':'Sign in or create an account in a new tab. Come back here when you’re ready to save.';
 }
 const text=node('p','Save your circuit and tuning as a new guitar or revision. Include the bench sheet to keep your applied scale, gauges, parts and wiring progress across devices.');
 const hint=node('small','Choose what to save each time. Photos stay in this browser.');
 const caption=node('strong',null,'rv-caption'),status=node('div',null,'rv-status');
 status.setAttribute('role','status');
 intro.append(eyebrow,heading,text,hint);actions.append(caption,save,account,join,sign,status);setMember(false);
 const panel=node('div',null,'rv-panel');
 panel.append(intro,actions);host.replaceChildren(panel);
 function update(next,key){
  epoch++;status.textContent='';
  try{draft=vaultDraft(next,key);caption.textContent=draft.label+' · '+draft.tuning;}
  catch{draft=null;caption.textContent='Check your circuit before saving.';}
  save.disabled=!draft||waiting;
 }
 save.addEventListener('click',()=>start(false));
 async function start(include){
  if(closed||!memberId||waiting||!draft||document.getElementById('guitar-editor'))return;
  waiting=save.disabled=true;status.textContent='Opening the save form…';
  const start=epoch,owner=memberId,ticket=++request;
  try{
   const state=collect?.();
   const load=state?import('./studio/bench-transfer.mjs?v=81a&cx=88').then(m=>m.prepareBench(state)).catch(()=>null):null;
   const [editor,,packet]=await Promise.all([import('./vault-editor.mjs?v=246'),dialogSheet(),load]);
   if(closed||owner!==memberId||request!==ticket)return;
   if(epoch!==start){status.textContent='Your setup changed. Review it and try again.';return;}
   status.textContent='';
   popup=editor.openVaultEditor({...draft,packet,include,expectedOwner:owner,context:state?.context,offer:!!state},(project,attached)=>{
    if(closed||request!==ticket||owner!==memberId||project?.owner_id!==owner)return;
    onSave?.({localId:state?.project},project);
    if(!closed&&epoch===start)status.textContent=attached?'Bench sheet saved. Choose Continue in Studio from My guitars on another device.':'Saved to your account. Open My guitars to view this revision.';
   });
  }catch{
   if(!closed&&request===ticket){
    status.textContent='Could not open the save form. Check your connection and try again.';
    if(include)host.scrollIntoView({block:'start'});
   }
  }finally{
   if(request===ticket){waiting=false;save.disabled=!draft||!memberId;}
  }
 }
 update(instrument,tuning);
 return {update,start,setMember,connect(getter,callback){collect=getter;onSave=callback},destroy(){
  closed=true;popup?.dispose();host.replaceChildren();
 }};
}
