// Preferences only. Never store an address, an auth response or a basket copy.
// Eligibility and prices always come from checkout, never a query parameter.
export const code='APPARITION10';
export const accountReturnMarker='apparition.welcome.account.v2';
export const qrMarker='apparition.welcome.ref.v1';
const hour=60*60*1000;
const lifetime=key=>key===accountReturnMarker?24*hour:hour;
export function storageFor(view,kind){
 try{return view[kind];}catch{return undefined;}
}
export function mark(storage,key,now=Date.now()){
 try{storage.setItem(key,String(now+lifetime(key)));return true;}catch{return false;}
}
export function marked(storage,key,now=Date.now()){
 try{
  const until=Number(storage.getItem(key));
  if(Number.isSafeInteger(until)&&until>now&&until<=now+lifetime(key))return true;
  storage.removeItem(key);
 }catch{}
 return false;
}
export function clear(storage,key){try{storage.removeItem(key);}catch{}}
export function forgetOffer(local,session){
 clear(local,accountReturnMarker);
 clear(session,qrMarker);
}
export function matches(value){return typeof value==='string'&&value.trim().toUpperCase()===code;}
export function accountPath(mode){
 if(mode!=='signup'&&mode!=='signin')throw Error('Invalid account action.');
 return '/account/?welcome='+mode;
}
// Capture flags only. The provider can consume the callback in its own startup.
export function callbackFlags(href){
 const url=new URL(href),sources=[url.searchParams,new URLSearchParams(url.hash.slice(1))];
 const has=key=>sources.some(params=>params.has(key));
 return {
  code:has('code'),
  failed:['error','error_code','error_description'].some(has),
  expired:sources.some(p=>p.get('error_code')==='otp_expired'||p.get('error')==='otp_expired'),
  recovery:sources.some(p=>p.get('type')==='recovery')
 };
}
export function welcomeAccountIntent(href,storage,flags=callbackFlags(href)){
 const mode=new URL(href).searchParams.get('welcome');
 const expected=mode==='signup'||mode==='signin'||flags.code;
 const valid=expected&&!flags.failed&&!flags.recovery&&marked(storage,accountReturnMarker);
 return {pending:valid,view:valid&&mode==='signup'?'signup':'signin'};
}
export function completeAccountReturn(storage,location,verified,recovery,session){
 if(!verified||recovery||!marked(storage,accountReturnMarker))return false;
 // An email link may open a fresh tab. Restore its own short-lived preference
 // only after getUser has verified the account. Never follow a supplied URL.
 if(session)mark(session,qrMarker);
 clear(storage,accountReturnMarker);
 location.assign('/checkout/?welcome=verified');
 return true;
}
