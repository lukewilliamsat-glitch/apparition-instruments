import {bookmarkKey,readBookmark,bookmarkLabel} from './bookmark.mjs?v=75a&cx=88';
const authKey='apparition.customer.auth.v1';
export function accountSave(root,vault,reopen){
 const q=id=>root.querySelector('#rs-'+id);
 const note=q('kept'),save=q('keep'),signup=q('signup'),signin=q('signin'),mine=q('my-guitars');
 const resume=q('resume'),remove=q('remove'),confirm=q('confirm');
 let owner=null,version=0,client,sub,last,checking=false;
 function legacy(){
  try{last=readBookmark(localStorage.getItem(bookmarkKey))}catch{last=null}
  resume.hidden=remove.hidden=!last;
  confirm.hidden=true;
  resume.title=last?bookmarkLabel(last):'';
 }
 resume.addEventListener('click',()=>{legacy();if(last)reopen(last)});
 remove.addEventListener('click',()=>{remove.hidden=true;confirm.hidden=false;q('no').focus()});
 q('no').addEventListener('click',()=>{legacy();remove.focus()});
 q('yes').addEventListener('click',()=>{
  try{localStorage.removeItem(bookmarkKey);legacy();(owner?save:signup).focus()}
  catch{note.textContent='Couldn’t clear your previous setup from this browser.'}
 });
 function present(id,reason=''){
  owner=id;delete note.dataset.offline;
  vault?.setMember?.(owner);
  root.dataset.account=owner?'member':'guest';
  save.hidden=mine.hidden=!owner;signup.hidden=signin.hidden=!!owner;
  save.disabled=!owner||!vault;
  note.textContent=reason||(owner?(vault?'Include the bench sheet to keep your finish, strings and wiring progress.':'The save form is unavailable. Reload Studio to try again.'):'Create an account or sign in, then come back to this tab to save your setup.');
 }
 async function refresh(){
  const n=++version;
  let stored=false;
  try{stored=!!localStorage.getItem(authKey)}catch{}
  if(!stored&&!client){checking=false;present(null);return}
  checking=true;
  try{
   client??=(await import('../../account/client.mjs?build=afbac1358e782b588d222960eebb03f170a026bb')).customerAuth;
   if(n!==version)return;
   sub??=client.onAuthStateChange((event,session)=>{
    if(event==='INITIAL_SESSION')return;
    if(!session||event==='SIGNED_OUT'||event==='PASSWORD_RECOVERY'){
     version++;checking=false;present(null);return;
    }
    if(owner&&session.user?.id!==owner){
     version++;checking=false;present(null);
    }
    if(session.user?.id!==owner&&!checking)setTimeout(refresh,0);
   });
   const user=(await client.getSession()).data?.session?.user;
   if(n!==version)return;
   if(!user?.id){present(null);return}
   if(owner&&user.id!==owner)present(null);
   // An offline editor can be retried, but it must still verify identity on save.
   if(owner===user.id&&navigator.onLine===false){
    note.dataset.offline='true';note.textContent='Offline. Keep this tab open and retry the save when connected.';return;
   }
   const {data,error}=await client.getUser();
   if(n!==version)return;
   const u=data?.user;
   if(error||!u?.id||user.id!==u.id||!u.email_confirmed_at||u.is_anonymous){
    present(null,'Sign in with a verified email to save your setup.');return;
   }
   if(u.id!==owner||note.dataset.offline)present(u.id);
  }catch{if(n===version)present(null,'We couldn’t check your account. Sign in and return here to retry.')}
  finally{if(n===version)checking=false}
 }
 save.addEventListener('click',async()=>{
  if(!owner||!vault||save.disabled)return;
  save.disabled=true;
  try{
   await vault.start(true);
   if(owner&&!document.getElementById('guitar-editor'))note.textContent='Couldn’t open the save form. Check your connection and try again.';
  }finally{save.disabled=!owner||!vault}
 });
 window.addEventListener('storage',e=>{
  if(!e.key||e.key===bookmarkKey)legacy();
  if(e.key&&e.key!==authKey)return;
  // A storage event can invalidate an owner immediately. It never grants access.
  let same=false;
  try{same=!!owner&&JSON.parse(e.newValue)?.user?.id===owner}catch{}
  if(!same){version++;checking=false;present(null)}
  if(e.newValue)refresh();
 });
 window.addEventListener('online',()=>refresh());
 window.addEventListener('pageshow',e=>{if(e.persisted){legacy();refresh()}});
 window.addEventListener('focus',()=>{if(!checking)refresh()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!checking)refresh()});
 legacy();refresh();
 return project=>{if(owner&&project?.owner_id===owner)note.textContent='Saved to your account. Open My guitars to see this revision.'};
}
