import {createPrivateKey} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {providerJSON} from './provider-json.mjs';

const keyEndpoint='https://apiz.ebay.com/developer/key_management/v1/signing_key';
const keyError=stage=>Object.assign(new Error('Finance key workflow failed'),{stage});
function privateKey(value){
 if(typeof value!=='string'||value.length>12000)throw keyError('provider key format');
 const raw=value.trim().replace(/^-----BEGIN PRIVATE KEY-----/,'').replace(/-----END PRIVATE KEY-----$/,'').replace(/\s/g,'');
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))throw keyError('provider key format');
 try{
  const key=createPrivateKey({key:Buffer.from(raw,'base64'),format:'der',type:'pkcs8'});
  if(key.asymmetricKeyType!=='ed25519')throw Error();
  return '-----BEGIN PRIVATE KEY-----\n'+raw.match(/.{1,64}/g).join('\n')+'\n-----END PRIVATE KEY-----\n';
 }catch{throw keyError('provider key format');}
}
export async function provisionFinanceKey({c,acquireToken,fetcher,clock}){
 let t;
 try{t=await acquireToken('production',c,{grant_type:'client_credentials',scope:'https://api.ebay.com/oauth/api_scope'});}
 catch{throw keyError('application token');}
 const call=providerJSON((url,method)=>url.href===keyEndpoint&&method==='POST',fetcher);
 let res;
 try{
  res=await call({url:keyEndpoint,method:'POST',timeoutMs:8000,maxBytes:24000,
   headers:{Authorization:'Bearer '+t.access_token,'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify({signingKeyCipher:'ED25519'})});
 }catch{throw keyError('key creation transport');}
 if(res.status!==200&&res.status!==201)throw keyError('key creation HTTP '+res.status);
 const value=res.body,expiresAt=Number(value?.expirationTime)*1000,jwe=value?.jwe;
 if(typeof jwe!=='string'||jwe.length>12000||!/^[-_A-Za-z0-9]+(?:\.[-_A-Za-z0-9]*){4}$/.test(jwe)
    ||!Number.isSafeInteger(expiresAt)||expiresAt<clock()+30*86400000||expiresAt>clock()+4*366*86400000)
  throw keyError('provider key metadata');
 return {privateKeyPem:privateKey(value.privateKey),jwe,expiresAt};
}

const money=value=>Number.isSafeInteger(value)?value:null;
const label=value=>typeof value==='string'&&/^[\w .:/!-]{1,100}$/.test(value)?value:null;
const countBy=(items,key)=>{
 const grouped=new Map();for(const item of items){const name=key(item)??'Unavailable';grouped.set(name,(grouped.get(name)??0)+1);}
 return Object.fromEntries(grouped);
};
export function operationalSummary(kind,{status,body}){
 if(status!==200)return {status,reason:typeof body?.error==='string'?body.error.slice(0,160):'Unavailable'};
 if(kind==='identity')return {status,verified:body.verified===true,marketplace:label(body.marketplace),seller:label(body.seller)};
 if(kind==='orders'){
  const rows=body.rows,lines=rows.flatMap(r=>r.lines);
  const offers=new Map();
  for(const l of lines){
   const ref=[label(l.listing),label(l.variationId),label(l.sku)];
   const id=JSON.stringify(ref);
   if(!offers.has(id)&&offers.size<50)offers.set(id,{listing:ref[0],variation:ref[1],sku:ref[2],
    canonicalSku:label(l.mapping?.sku),units:money(l.mapping?.units),issue:label(l.mapping?.issue)});
  }
  return {status,orders:rows.length,orderLines:lines.length,fulfilment:countBy(rows,r=>label(r.fulfilment)),
   exactLocalMatches:rows.filter(r=>r.local).length,missingLocal:rows.filter(r=>!r.local).length,
   discountsAvailable:rows.filter(r=>money(r.discount)!==null).length,refundsAvailable:rows.filter(r=>r.refunds?.some(f=>money(f)!==null)).length,
   buyerPostageAvailable:rows.filter(r=>money(r.postage)!==null).length,offers:[...offers.values()]};
 }
 if(kind==='comparison'){
  const rows=body.rows,found=rows.filter(p=>p.provider);
  return {status,compared:rows.length,matches:found.length,unavailable:rows.length-found.length,
   noReference:rows.filter(p=>!p.local.external_reference).length,review:found.slice(0,20).map(({local,provider})=>({
    local:label(local.reference),localStatus:label(local.status??local.order_status),providerStatus:label(provider.fulfilment),
    localTotal:money(local.total_pence),providerTotal:money(provider.cost)
   }))};
 }
 const rows=body.transactions;
 return {status,transactions:rows.length,payouts:body.payouts.length,types:countBy(rows,x=>label(x.type)),
  amountsAvailable:countBy(rows.filter(x=>money(x.amount)!==null),x=>label(x.type)),linked:rows.filter(x=>x.ref).length};
}
