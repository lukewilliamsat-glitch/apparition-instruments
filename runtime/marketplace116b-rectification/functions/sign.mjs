import {createPrivateKey,sign as signBytes} from 'node:crypto';
import {Buffer} from 'node:buffer';
const matchEnvironment=e=>['production','sandbox'].includes(e);
const host=(prefix,e)=>prefix+(e==='sandbox'?'.sandbox':'')+'.ebay.com';
function identifier(value){if(!/^[A-Za-z0-9_-]{1,64}$/.test(value))throw Error('Invalid connection alias');}
export function ukFinanceSigner({environment='sandbox',vault,now=()=>Date.now()}){
 if(!matchEnvironment(environment)||typeof vault?.signingKey!=='function')throw Error('Private eBay signing key store required');
 return async({account,method,url})=>{
  identifier(account,'connection alias');
  const u=new URL(url);
  if(u.origin!=='https://'+host('apiz',environment)||!['/sell/finances/v1/transaction','/sell/finances/v1/payout','/sell/finances/v1/billing_activity'].includes(u.pathname)||u.username||u.password||u.hash||method!=='GET')
   throw Error('eBay signature requested outside Finance read contract');
  const k=await vault.signingKey({account,environment});
  const timestamp=Math.floor(now()/1000);
  if(!k||k.account!==account||k.environment!==environment||!Number.isSafeInteger(k.expiresAt)||k.expiresAt<=now()||
    !/^[-_A-Za-z0-9]+(?:\.([-_A-Za-z0-9]*)){4}$/.test(k.jwe??'')||k.jwe.length>12000)throw Error('eBay signing key missing or expired');
  try{
   const pem=k.privateKeyPem;
   const match=typeof pem==='string'&&/^-----BEGIN PRIVATE KEY-----\s*([A-Za-z0-9+/=\s]+)-----END PRIVATE KEY-----$/.exec(pem.trim());
   const key=match?createPrivateKey({key:Buffer.from(match[1].replace(/\s/g,''),'base64'),format:'der',type:'pkcs8'}):createPrivateKey(pem);
   const alg=key.asymmetricKeyType==='ed25519'?null:key.asymmetricKeyType==='rsa'?'RSA-SHA256':undefined;
   if(alg===undefined)throw Error();
   const params='("x-ebay-signature-key" "@method" "@path" "@authority");created='+timestamp;
   const base='"x-ebay-signature-key": '+k.jwe+'\n"@method": GET\n"@path": '+u.pathname+'\n"@authority": '+u.host+'\n"@signature-params": '+params;
   return {'x-ebay-signature-key':k.jwe,'signature-input':'sig1='+params,signature:'sig1=:'+signBytes(alg,Buffer.from(base,'ascii'),key).toString('base64')+':'};
  }catch{throw Error('Finance signature could not be generated');}
 };
}

