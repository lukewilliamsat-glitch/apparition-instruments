export const code='APPARITION10';
export const verifyMarker='apparition.welcome.verify.v1';
export const qrMarker='apparition.welcome.ref.v1';
export function mark(storage,key,now=Date.now()){
 try{storage.setItem(key,String(now+60*60*1000));return true;}catch{return false;}
}
export function marked(storage,key,now=Date.now()){
 try{const until=Number(storage.getItem(key));if(Number.isFinite(until)&&until>now)return true;storage.removeItem(key);}catch{}
 return false;
}
export function clear(storage,key){try{storage.removeItem(key);}catch{}}
export function matches(value){return typeof value==='string'&&value.trim().toUpperCase()===code;}
export async function emailLink(auth,email,storage){
 const address=email.trim();
 if(address.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(address))throw Error('Enter a valid email address.');
 if(!mark(storage,verifyMarker))throw Error('Enable browser storage to receive your verification link.');
 try{
  const {error}=await auth.signInWithOtp({email:address,options:{emailRedirectTo:'https://apparitioninstruments.co.uk/account/',shouldCreateUser:true}});
  if(error)throw error;
 }catch{clear(storage,verifyMarker);throw Error('We could not send your verification link. Please wait a moment and retry.');}
}
