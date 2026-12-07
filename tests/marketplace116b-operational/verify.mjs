import {Buffer} from 'node:buffer';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,verify} from 'node:crypto';
import {provisionFinanceKey,operationalSummary,reconcileOperationalOrders,validateFinanceKey} from './operations.mjs';
import {ukFinanceSigner} from './sign.mjs';
import {createHandler} from './handler.mjs';
const clock=()=>Date.parse('2026-12-07T20:40:00Z'),seller='fixture-merchant',app={id:'fixture-app',secret:'fixture-password'};
const pair=generateKeyPairSync('ed25519'),privateKey=pair.privateKey.export({format:'der',type:'pkcs8'}).toString('base64');
const providerKey={privateKey,jwe:'fixture..protected.iv.tag',expirationTime:Math.floor(clock()/1000)+86400*366};
const expectedRoute='https://apiz.ebay.com/developer/key_management/v1/signing_key';
let count=0;
const key=await provisionFinanceKey({c:app,clock,acquireToken:async(env,c,p)=>{
 assert.equal(env,'production');assert.equal(p.grant_type,'client_credentials');assert.equal(p.scope,'https://api.ebay.com/oauth/api_scope');
 return {access_token:'fixture-app-token'};
},fetcher:async(url,req)=>{
 count++;assert.equal(url.href,expectedRoute);assert.equal(req.method,'POST');assert.equal(req.redirect,'error');
 assert.deepEqual(JSON.parse(req.body),{signingKeyCipher:'ED25519'});return Response.json(providerKey,{status:201});
}});
assert.equal(count,1);assert.equal(key.expiresAt,providerKey.expirationTime*1000);
const signer=ukFinanceSigner({environment:'production',now:clock,vault:{signingKey:()=>({...key,account:seller,environment:'production'})}});
const headers=await signer({account:seller,method:'GET',url:'https://apiz.ebay.com/sell/finances/v1/transaction'});
const params=headers['signature-input'].slice(5);
const payload='"x-ebay-signature-key": '+key.jwe+'\n"@method": GET\n"@path": /sell/finances/v1/transaction\n"@authority": apiz.ebay.com\n"@signature-params": '+params;
assert(verify(null,Buffer.from(payload),pair.publicKey,Buffer.from(headers.signature.split(':')[1],'base64')));
await assert.rejects(signer({account:seller,method:'POST',url:'https://apiz.ebay.com/sell/finances/v1/transaction'}),/outside/);
await assert.rejects(provisionFinanceKey({c:app,clock,acquireToken:async()=>({access_token:'fixture-token'}),fetcher:async()=>new Response(null,{status:403})}),e=>e.stage==='key creation HTTP 403');
const orders=operationalSummary('orders',{status:200,body:{rows:[{postage:0,refunds:[],discount:null,lines:[{listing:'123',variationId:'456',sku:'A-TEST',mapping:{sku:'canonical'}}],customer:'must-not-persist'}]}});
assert.equal(orders.buyerPostageAvailable,1);assert.equal(orders.discountsAvailable,0);assert(!JSON.stringify(orders).includes('must-not-persist'));
const run='00000000-0000-4000-8000-00000000116b',secret='a'.repeat(64);
let attempts=0;
const handler=createHandler(k=>k==='SUPABASE_SERVICE_ROLE_KEY'?'fixture-backend':undefined,async(url,options)=>{
 const req=JSON.parse(options.body);
 if(req.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(secret).digest('hex'));
 if(req.p_action==='take'){attempts++;return Response.json(null);}
 throw Error('Unexpected operation.');
},clock,{scheduled:true});
const trigger=(header,payload)=>handler(new Request('https://scheduler.invalid',{method:'POST',headers:{'x-marketplace-scheduler':header},body:JSON.stringify(payload)}));
assert.equal((await trigger('b'.repeat(64),{operational:run})).status,401);assert.equal(attempts,0);
assert.equal((await trigger(secret,{operational:run,action:'import'})).status,400);assert.equal(attempts,0);
assert.equal((await trigger(secret,{operational:run})).status,204);assert.equal(attempts,1);
console.log('Finance provider request, independent Ed25519 validation, exact scheduler guard and PII-free report passed.');

const found=await reconcileOperationalOrders(async req=>{
 const all=Array.from({length:29},(_,i)=>({id:'id-'+i,reference:'AI-'+i,external_reference:'e-'+i,status:'completed',total_pence:500}));
 if(req.action==='locals')return {status:200,body:{rows:all.slice(req.offset,req.offset+20),total:29,next:req.offset===0?20:null}};
 if(req.action==='compare'){assert(req.refs.length<=20);return {status:200,body:{rows:all.filter(x=>req.refs.includes(x.id)).map(local=>({local,provider:{cost:500,fulfilment:'FULFILLED'}}))}};}
 return {status:200,body:{fields:[{name:'Ad fee',state:'different'}]}};
});
assert.equal(found.compared,29);assert.equal(found.totalsMatch,29);assert.equal(found.financialsRead,29);assert.equal(found.financePreview['Ad fee'].different,29);
console.log('Bounded full local reconciliation, exact total comparison and read-only Finance classification passed.');

await validateFinanceKey(key,'fixture-access',async(env,kind,path,access,args,headers)=>{
 assert.equal(kind,'apiz');assert.equal(path,'/sell/finances/v1/transaction');assert.equal(args.limit,'1');
 assert.equal(access,'fixture-access');assert(headers.signature);return {status:200,body:{transactions:[]}};
},clock);
await assert.rejects(validateFinanceKey(key,'fixture-access',async()=>({status:401}),clock),err=>err.stage==='signed verification');
console.log('Finance replacement cannot persist before the bounded signed verification passes.');
