import {publicBackendConfig as config} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {btn,esc,tell,$} from './ui.mjs';
export async function customer(){
 const {customerAuth:auth}=await import('../account/client.mjs');
 const {data:{session}}=await auth.getSession();
 if(!session)throw Error('Sign in to your Apparition account first.');
 const {data,error}=await auth.getUser(session.access_token);
 if(error||!data?.user?.email_confirmed_at||data.user.id!==session.user.id)throw Error('Confirm your email and sign in again.');
 return {subject:data.user.id,token:session.access_token,email:data.user.email,auth};
}
export async function api(path,auth,body,signal){
 const res=await fetch(config.url+'/rest/v1/'+path,{method:body?'POST':'GET',headers:{apikey:config.publishableKey,...auth?{Authorization:'Bearer '+auth.token}:{},'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store',signal});
 if(!res.ok)throw Error(res.status===409?'A newer revision exists. Reopen the account copy.':res.status===401||res.status===403?'Session expired or access denied.':'Account service unavailable. Local changes remain on this device.');
 return res.status===204?null:res.json();
}
export const shelfView=`<details class="box"><summary>Account backup</summary><p>This device copy is shared with anyone using this browser profile. Sign in to keep a separate backup on your Apparition account. Check the account before transferring. Replacing a copy overwrites its previous contents.</p><div class="actions"><a href="/account/" target="_blank" rel="noopener">Sign in →</a>${btn('inspect','Check account copy')}</div><div id="transfer"></div></details>`;
export function shelf(kind,store,paint,allowRestore=()=>true){
 let previous;
 return {
  async inspect(){
   previous=null;$('#transfer').replaceChildren();
   const u=await customer(),data=await api('ai_lab_books?select=revision,updated_at&kind=eq.'+kind+'&owner_id=eq.'+u.subject,u);
   if(!Array.isArray(data)||data.length>1||data.length&&!Number.isSafeInteger(data[0].revision))throw Error('Could not read the account revision.');
   previous={owner:u.subject,rev:data[0]?.revision||0,raw:JSON.stringify(store.data)};
   $('#transfer').innerHTML=`<p>${esc(u.email)} · ${previous.rev?'Account revision '+previous.rev:'No backup yet'}</p><div class="actions">${btn('transfer',previous.rev?'Replace account copy':'Save account copy','save')}${previous.rev?btn('transfer','Replace device copy','load'):''}</div>`;
  },
  async transfer(which){
   const prev=previous;previous=null;$('#transfer').replaceChildren();
   const u=await customer();
   if(!prev||u.subject!==prev.owner||prev.raw!==JSON.stringify(store.data))throw Error('Account or data changed. Check again.');
   if(which==='save'){
    const rev=await api('rpc/ai_lab_save',u,{book_kind:kind,expected:prev.rev,content:store.data});
    if(!Number.isSafeInteger(rev)||rev!==prev.rev+1)throw Error('Account save unconfirmed. Check again.');
    tell('Account copy saved · revision '+rev);
   }else{
    const [row]=await api('ai_lab_books?select=payload&owner_id=eq.'+u.subject+'&kind=eq.'+kind+'&revision=eq.'+prev.rev,u);
    if(!row||prev.raw!==JSON.stringify(store.data)||(await customer()).subject!==prev.owner)throw Error('Data changed. Check the account again.');
    if(!allowRestore())return;store.save(row.payload);paint();tell('Device copy restored.');
   }
  }
 };
}
