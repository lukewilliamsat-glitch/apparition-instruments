import {createHash,createHmac,createPublicKey,createVerify} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {providerJSON} from './provider-json.mjs';

export const endpoint='https://acdxpxvksvdwfajntzfx.supabase.co/functions/v1/marketplace116a-deletion';
const trust='https://api.ebay.com';
const tokenPath='/identity/v1/oauth2/token';
const keyPattern=/^\/commerce\/notification\/v1\/public_key\/[A-Za-z0-9_-]{1,120}$/;
const validIdentity=x=>typeof x==='string'&&x.length>=1&&x.length<=150&&!/\p{Cc}/u.test(x);
const validLegacy=x=>typeof x==='string'&&x.length>=1&&x.length<=2048&&!/\p{Cc}/u.test(x);
function bytes(value,maximum){
 if(typeof value!=='string'||value.length>maximum||!(/^[A-Za-z0-9+/]+={0,2}$/.test(value)||/^[A-Za-z0-9_-]+={0,2}$/.test(value)))return null;
 const padded=value.replace(/-/g,'+').replace(/_/g,'/'),raw=Buffer.from(padded,'base64');
 const canonical=raw.toString('base64');
 return (padded===canonical||padded===canonical.replace(/=+$/,''))&&raw.length?raw:null;
}
const reply=(status,body)=>body?Response.json(body,{status,headers:{'Cache-Control':'no-store'}}):new Response(null,{status,headers:{'Cache-Control':'no-store'}});

function notificationIdentity(value){
 const keys={};
 if(validIdentity(value?.userId))keys.userId=value.userId;
 if(validIdentity(value?.username))keys.username=value.username;
 if(validLegacy(value?.eiasToken))keys.eiasToken=value.eiasToken;
 return keys;
}
function buyerHashes(secret,{userId,username,eiasToken}){
 return [['id',userId],['username',username],['eias',eiasToken]].filter(([,value])=>value!==undefined)
  .map(([kind,value])=>createHmac('sha256',secret).update(kind+'\0'+(kind==='username'?value.toLowerCase():value)).digest('hex'));
}

export function verifyDeletion(raw,signature,key,report=()=>{}){
 if(!key){report('key-not-found');return false;}
 const material=typeof key.key==='string'&&key.key.length<=4000
  ? /^-----BEGIN PUBLIC KEY-----\s*([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----$/.exec(key.key.trim())
  : null;
 const spki=material&&bytes(material[1].replace(/\s/g,''),4000);
 if(!spki||String(key.algorithm).toLowerCase()!=='ecdsa'){report('key-format');return false;}
 const digest=String(key.digest??'').toLowerCase().replace('-','');
 if(!['sha1','sha256'].includes(digest)||(signature.digest&&String(signature.digest).toLowerCase().replace('-','')!==digest)){
  report('digest-metadata');return false;
 }
 const provided=bytes(signature.signature,600);
 if(!provided){report('signature-encoding');return false;}
 try{
  const publicKey=createPublicKey({key:spki,format:'der',type:'spki'});
  if(publicKey.asymmetricKeyType!=='ec'){report('key-not-ec');return false;}
  const matches=payload=>{
   const verifier=createVerify(digest);
   verifier.update(payload);
   verifier.end();
   return verifier.verify(publicKey,provided);
  };
  if(matches(raw)){report('verified-original');return true;}
  // The official Node SDK verifies the compact UTF-8 serialization of parsed JSON.
  // This fallback verifies the exact object used for intake, with the same provider key and digest.
  let message;
  try{message=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{report('signature-mismatch');return false;}
  const compact=Buffer.from(JSON.stringify(message),'utf8');
  if(!raw.equals(compact)&&matches(compact)){report('verified-sdk-json');return true;}
  report('signature-mismatch');return false;
 }catch{report('crypto-runtime');return false;}
}

const tokenMissing=get=>!get('EBAY116_CLIENT_ID')?.trim()||!get('EBAY116_CLIENT_SECRET')?.trim();

export function deletionHandler(get,request=fetch,clock=Date.now,log=console.info){
 const keys=new Map(),reported=new Map();
 function report(stage){
  const last=reported.get(stage);
  if(last!==undefined&&clock()-last<60000)return;
  reported.set(stage,clock());
  log(JSON.stringify({event:'marketplace116b_notification',stage}));
 }
 let token=null;
 const route=providerJSON((url,method)=>url.origin===trust&&!url.search&&
  (url.pathname===tokenPath&&method==='POST'||keyPattern.test(url.pathname)&&method==='GET'),request);
 async function getKey(id){
  const entry=keys.get(id);
  if(entry?.until>clock())return entry.value;
  if(!token||token.expiresAt<clock()+30000){
   const app=get('EBAY116_CLIENT_ID'),secret=get('EBAY116_CLIENT_SECRET');
   if(!app||!secret)throw Error('Keyset unavailable');
   const r=await route({url:trust+tokenPath,method:'POST',timeoutMs:4000,maxBytes:10000,
    headers:{Authorization:'Basic '+Buffer.from(app+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'client_credentials',scope:'https://api.ebay.com/oauth/api_scope'}).toString()});
   if(r.status!==200||typeof r.body?.access_token!=='string'||!Number.isSafeInteger(r.body.expires_in))throw Error('Provider token unavailable');
   token={value:r.body.access_token,expiresAt:clock()+r.body.expires_in*1000};
  }
  const result=await route({url:trust+'/commerce/notification/v1/public_key/'+id,method:'GET',
   timeoutMs:4000,maxBytes:12000,headers:{Authorization:'Bearer '+token.value}});
  if(result.status===404)return null;
  if(result.status!==200)throw Error('Provider verification key unavailable');
  if(keys.size>=64)keys.delete(keys.keys().next().value);
  keys.set(id,{value:result.body,until:clock()+3600000});
  return result.body;
 }
 return async req=>{
  const verification=get('EBAY116_DELETION_VERIFICATION_TOKEN'),salt=get('EBAY116_DELETION_SALT');
  if(get('EBAY116_DELETION_ENABLED')!=='true'||!/^[-\w]{32,80}$/.test(verification??'')||!/^[-\w]{32,128}$/.test(salt??'')||tokenMissing(get))return reply(404);
  const url=new URL(req.url);
  if(req.method==='GET'){
   const [code,...extra]=url.searchParams.getAll('challenge_code');
   if(extra.length||!code||code.length>1024||/\p{Cc}/u.test(code))return reply(400);
   return reply(200,{challengeResponse:createHash('sha256').update(code+verification+endpoint).digest('hex')});
  }
  if(req.method!=='POST')return reply(405);
  const signatureHeader=req.headers.get('x-ebay-signature');
  if(!signatureHeader){report('header-missing');return reply(412);}
  const encoded=bytes(signatureHeader,2000);
  if(!encoded){report('header-encoding');return reply(412);}
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415);
  let signature;
  try{signature=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(encoded));}catch{report('header-json');return reply(412);}
  if(String(signature?.alg).toLowerCase()!=='ecdsa'||typeof signature?.kid!=='string'||!/^[-\w]{1,120}$/.test(signature.kid)||!bytes(signature.signature,600)){
   report('header-fields');return reply(412);
  }
  try{
   const reader=req.body?.getReader();if(!reader)return reply(400);
   let length=0;const pieces=[];
   for(;;){const {value,done}=await reader.read();if(done)break;
    length+=value.length;if(length>24000){await reader.cancel();return reply(413);}
    pieces.push(value);
   }
   const raw=Buffer.concat(pieces),key=await getKey(signature.kid);
   if(!verifyDeletion(raw,signature,key,report))return reply(412);
   let data;
   try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{return reply(400);}
   const meta=data?.metadata,note=data?.notification,schema=meta?.schemaVersion;
   if(meta?.topic!=='MARKETPLACE_ACCOUNT_DELETION'||typeof schema!=='string'||!/^1(?:\.[0-9]{1,3}){0,2}$/.test(schema)
     ||!validIdentity(note?.notificationId)||!note.data||Array.isArray(note.data)||typeof note.data!=='object')return reply(400);
   const identity=notificationIdentity(note.data),identifiers=buyerHashes(salt,identity);
   if(!identifiers.length)return reply(400);
   const service=get('SUPABASE_SERVICE_ROLE_KEY');
   if(!service)return reply(503);
   const r=await request('https://acdxpxvksvdwfajntzfx.supabase.co/rest/v1/rpc/marketplace116b_privacy_intake',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),headers:{Authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'},
    body:JSON.stringify({p_event:createHash('sha256').update(note.notificationId).digest('hex'),p_identifiers:identifiers,p_identity:identity,p_schema:schema})});
   await r.body?.cancel();
   report(r.ok?'intake-acknowledged':'intake-unavailable');
   return reply(r.ok?204:503);
  }catch{report('provider-or-intake-unavailable');return reply(503);}
 };
}
