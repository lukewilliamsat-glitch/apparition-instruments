import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,sign,verify,createVerify} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {deletionHandler,endpoint} from './deletion.mjs';
import {deletionHandler as previous} from '../marketplace116b-runtime/deletion.mjs';

const env={EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_VERIFICATION_TOKEN:'v'.repeat(64),EBAY116_DELETION_SALT:'s'.repeat(64),
 EBAY116_CLIENT_ID:'fixture-app',EBAY116_CLIENT_SECRET:'fixture-app-secret',SUPABASE_SERVICE_ROLE_KEY:'fixture-service-role'};
const get=k=>env[k];
const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const pub=pair.publicKey.export({type:'spki',format:'pem'}).replace(/\n/g,'');
const seen=new Set(),records=[],stages=[];
let keyCalls=0, tokenCalls=0, unavailable=false;
const fetcher=async (input,options)=>{
 const url=new URL(input);
 if(url.origin==='https://api.ebay.com'&&url.pathname==='/identity/v1/oauth2/token'){
  tokenCalls++;assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
  assert.equal(new URLSearchParams(options.body).get('scope'),'https://api.ebay.com/oauth/api_scope');
  return Response.json({access_token:'fixture-provider-token',expires_in:7200});
 }
 if(url.origin==='https://api.ebay.com'&&url.pathname.startsWith('/commerce/notification/v1/public_key/')){
  keyCalls++;assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
  assert.equal(options.headers.Authorization,'Bearer fixture-provider-token');
  if(url.pathname.endsWith('/absent'))return new Response(null,{status:404});
  return Response.json({key:pub,algorithm:'ECDSA',digest:url.pathname.endsWith('/modern')?'SHA256':'SHA1'});
 }
 assert.equal(url.origin,new URL(endpoint).origin);
 assert.equal(url.pathname,'/rest/v1/rpc/marketplace116b_privacy_intake');
 assert.equal(options.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY);
 if(unavailable)return new Response(null,{status:503});
 const caseData=JSON.parse(options.body);
 assert.equal(caseData.p_identifiers.length,1);
 assert(!JSON.stringify(caseData.p_identifiers).includes('fixture-account'));
 if(!seen.has(caseData.p_event)){seen.add(caseData.p_event);records.push(caseData);}
 return new Response(null,{status:204});
};
const now=()=>1700000000000;
const handler=deletionHandler(get,fetcher,now,msg=>stages.push(JSON.parse(msg).stage));
const prior=previous(get,fetcher,now);
const fixture=id=>({metadata:{topic:'MARKETPLACE_ACCOUNT_DELETION',schemaVersion:'1.0'},notification:{notificationId:id,data:{userId:'fixture-account'}}});
const header=(bytes,{kid='legacy',digest='SHA1',encoding='base64'}={})=>{
 const signature=sign(digest.toLowerCase(),Buffer.from(bytes),pair.privateKey).toString(encoding);
 return Buffer.from(JSON.stringify({alg:'ecdsa',kid,digest,signature})).toString(encoding);
};
const post=(body,sig)=>new Request(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(sig?{'X-EBAY-SIGNATURE':sig}:{})},body});
const sdk=fixture('official-node-json');
const compact=JSON.stringify(sdk),pretty=JSON.stringify(sdk,null,2)+'\n';
const challenge=new Request(endpoint+'?challenge_code=fixture');
const expected=createHash('sha256').update('fixture'+env.EBAY116_DELETION_VERIFICATION_TOKEN+endpoint).digest('hex');
assert.deepEqual(await (await handler(challenge)).json(),{challengeResponse:expected});
assert.equal((await handler(post(pretty,null))).status,412);
assert.equal((await handler(post(pretty,'A'))).status,412);
assert.equal((await prior(post(pretty,header(compact)))).status,412);

const outcome=await handler(post(pretty,header(compact)));
if(outcome.status!==204){
 const pem=pub.replace(/(-----BEGIN PUBLIC KEY-----)/,'$1\n').replace(/(-----END PUBLIC KEY-----)/,'\n$1');
 const sig=sign('sha1',Buffer.from(compact),pair.privateKey);
 const report={stages};
 for(const [name,probe] of Object.entries({
  canImportPem:()=>Boolean(createPublicKey(pem)),
  canImportDer:()=>Boolean(createPublicKey({key:pair.publicKey.export({format:'der',type:'spki'}),format:'der',type:'spki'})),
  importedEc:()=>createPublicKey(pem).asymmetricKeyType==='ec',
  nativeOneShot:()=>verify('sha1',Buffer.from(compact),createPublicKey(pem),sig),
  nativeStreaming:()=>{const v=createVerify('sha1');v.update(compact);v.end();return v.verify(createPublicKey(pem),sig);},
  rawPrevious:async()=>(await prior(post(compact,header(compact)))).status===204,
 })){try{report[name]=await probe();}catch(error){report[name]=error?.code??error?.name??false;}}
 console.log(JSON.stringify(report));
}
assert.equal(outcome.status,204,stages.join(','));

assert.equal((await handler(post(pretty,header(compact)))).status,204);
assert.equal(records.length,1);
assert(stages.includes('verified-sdk-json'));
const modern=JSON.stringify(fixture('original-payload'),null,2)+'\n';
assert.equal((await handler(post(modern,header(modern,{kid:'modern',digest:'SHA256',encoding:'base64url'})))).status,204);
assert(stages.includes('verified-original'));
assert.equal((await handler(post(pretty.replace('fixture-account','changed'),header(compact)))).status,412);
assert.equal((await handler(post(pretty,header(compact,{kid:'modern'})))).status,412);
assert.equal((await handler(post(pretty,header(compact,{kid:'absent'})))).status,412);
assert.equal(tokenCalls,2);
assert.equal(keyCalls,4);
assert.equal(records.length,2);
unavailable=true;
assert.equal((await handler(post(pretty,header(compact)))).status,503);
assert.equal(records.length,2);
for(const key of ['EBAY116_DELETION_ENABLED','EBAY116_DELETION_VERIFICATION_TOKEN','EBAY116_DELETION_SALT','EBAY116_CLIENT_ID','EBAY116_CLIENT_SECRET']){
 const original=env[key];delete env[key];assert.equal((await handler(challenge)).status,404);env[key]=original;
}
assert(!JSON.stringify(stages).includes('fixture'));
console.log('SDK compact JSON, original bytes, SHA1 and SHA256, encoding, invalid and absent signatures, replay, and durable intake contract passed.');
