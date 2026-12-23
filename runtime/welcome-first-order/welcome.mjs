export const code='APPARITION10';
export const accountReturnMarker='apparition.welcome.account.v2';
export const qrMarker='apparition.welcome.ref.v1';
const hour=60*60*1000;
export function mark(storage,key,now=Date.now()){
 try{storage.setItem(key,String(now+(key===accountReturnMarker?24*hour:hour)));return true;}catch{return false;}
}
export function marked(storage,key,now=Date.now()){
 try{const until=Number(storage.getItem(key));if(Number.isFinite(until)&&until>now)return true;storage.removeItem(key);}catch{}
 return false;
}
export function clear(storage,key){try{storage.removeItem(key);}catch{}}
export function matches(value){return typeof value==='string'&&value.trim().toUpperCase()===code;}
export function accountPath(mode){
 if(mode!=='signup'&&mode!=='signin')throw Error('Invalid account action.');
 return '/account/?welcome='+mode;
}
export function welcomeAccountIntent(href,storage){
 const url=new URL(href),mode=url.searchParams.get('welcome');
 const valid=marked(storage,accountReturnMarker)&&!url.searchParams.has('error')&&!new URLSearchParams(url.hash.slice(1)).has('error');
 return {pending:valid,view:valid&&mode==='signup'?'signup':'signin'};
}
export function completeAccountReturn(storage,location,verified,recovery){
 if(!verified||recovery||!marked(storage,accountReturnMarker))return false;
 clear(storage,accountReturnMarker);
 location.assign('/checkout/?welcome=verified');
 return true;
}
