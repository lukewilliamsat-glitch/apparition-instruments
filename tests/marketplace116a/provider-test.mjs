import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {historyWindows} from './edge/history.mjs';
import {buyerHashes,deletionHandler} from './edge/deletion.mjs';
import {mappingFor,dispatchPayload} from './edge/orders.mjs';
import {quantityPlan} from './edge/outbound.mjs';
import {createHandler} from './edge/handler.mjs';

const root=pathToFileURL(resolve(process.argv[2])+'/'),until=Date.parse('2026-12-01T12:00:00.000Z');
const windows=historyWindows('2022-03-01T00:00:00Z','2026-10-01T00:00:00Z',until);
assert.ok(windows.length>36);
for(const [i,w] of windows.entries()){
 assert.ok(Date.parse(w.through)-Date.parse(w.from)<31*86400000);
 if(i)assert.equal(Date.parse(w.from),Date.parse(windows[i-1].through)+1);
}
assert.throws(()=>historyWindows('2018-03-01','2026-10-01',until),/last five years/);
const mini={listing:'128091459184',sku:'AI-POT-ALPHA-A500K-MINI-S01',target:'AI-Pot-SS-AlphaMini-A500K',units:1};
assert.equal(mappingFor({legacyItemId:mini.listing,sku:mini.sku},[mini],[]).allocation,'marketplace-only');
assert.ok(mappingFor({legacyItemId:mini.listing,sku:''},[mini],[]).issue);
const pair={listing:'128216323533',sku:'AI-CAP-CDE-225P-473J-M02',target:'cde-047',units:2,issue:'Measured QC required'};
assert.equal(mappingFor({legacyItemId:pair.listing,sku:pair.sku},[pair],[]).units,2);
const offer={listing:'100000000001',sku:'synthetic-stock',method:'trading',quantity:4,unitsPerSale:1},variant={...offer,listing:'100000000002',quantity:1,unitsPerSale:2};
assert.throws(()=>quantityPlan([offer,variant],5),/shared physical/);
assert.equal(quantityPlan([offer,variant],6).length,2);
assert.throws(()=>quantityPlan([offer,offer],8),/Duplicate/);
assert.equal(dispatchPayload([{lineItemId:'fixture',quantity:1}],null,null,new Date(until).toISOString()).trackingNumber,undefined);

const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const endpoint='https://acdxpxvksvdwfajntzfx.supabase.co/functions/v1/marketplace116a-deletion';
const payload=JSON.stringify({metadata:{topic:'MARKETPLACE_ACCOUNT_DELETION'},notification:{notificationId:'test-notification',data:{userId:'synthetic-opaque-id',username:'fake-reference'}}});
const secret='I'.repeat(40),token='K'.repeat(40);
const header=Buffer.from(JSON.stringify({alg:'ECDSA',kid:'fixture-key',digest:'SHA256',signature:sign('SHA256',Buffer.from(payload),privateKey).toString('base64')})).toString('base64');
const data={EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_VERIFICATION_TOKEN:token,EBAY116_DELETION_SALT:secret,
 EBAY116_CLIENT_ID:'synthetic-app',EBAY116_CLIENT_SECRET:'synthetic-secret',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service'};
let events=0,keys=0;
const receiver=deletionHandler(k=>data[k],async(url,options)=>{
 const name=new URL(url).pathname;
 if(name.endsWith('/token'))return Response.json({access_token:'test',expires_in:7200});
 if(name.endsWith('/public_key/fixture-key')){keys++;return Response.json({algorithm:'ECDSA',digest:'SHA256',key:publicKey.export({type:'spki',format:'pem'})});}
 if(name.endsWith('/marketplace116a_privacy_event')){
  const received=JSON.parse(options.body);
  assert.deepEqual(received.p_identifiers,buyerHashes(secret,JSON.parse(payload).notification.data));
  assert.ok(!options.body.includes('fake-reference'));
  events++;return Response.json(true);
 }
 throw Error('Unexpected transport');
},()=>until);
const challenge=await (await receiver(new Request(endpoint+'?challenge_code=fixture'))).json();
assert.equal(challenge.challengeResponse,createHash('sha256').update('fixture'+token+endpoint).digest('hex'));
const webhook=body=>receiver(new Request(endpoint,{method:'POST',headers:{'x-ebay-signature':header},body}));
assert.equal((await webhook(payload+' ')).status,412);
assert.equal((await webhook(payload)).status,204);
assert.equal(keys,1);assert.equal(events,1);
assert.equal((await deletionHandler(()=>undefined)(new Request(endpoint))).status,404);
const scheduled=createHandler(()=>undefined,async()=>{throw Error('No transport expected');},()=>until,{scheduled:true});
assert.equal((await scheduled(new Request(endpoint,{method:'POST',body:'{}'}))).status,401);

const {postageAmount,purchaseUnitText}=await import(new URL('admin/ironclad/purchase-costs.mjs',root));
assert.equal(postageAmount({freight:315,duty:334}),315);assert.equal(postageAmount({duty:334}),null);
assert.equal(purchaseUnitText(2057,50),'£0.4114');
const {calculateEconomicsV2}=await import(new URL('admin/orders/economics-v2.mjs',root));
const fee=(id,category,actualMinor)=>({id,category,actualMinor,direction:'charge',method:'fixed',state:'confirmed',source:'Fixture'});
const money=calculateEconomicsV2({
 policyVersion:'marketplace-contribution-v2',currency:'GBP',paymentBreakdownBasis:'customer_gross',actualPaidMinor:399,marketplaceTaxMinor:null,
 marketplaceTaxState:'unknown',tax:{state:'not_applicable'},postageMinor:99,
 lines:[{id:'line',quantity:1,unitPriceMinor:300,priceBasis:'net',unitCostMicro:398457,costState:'estimated',costSource:'Fixture historical estimate'}],
 fees:[fee('fee','marketplace',89),fee('ad','advertising',24)],feesComplete:true,discount:{kind:'none'},
 costs:{packaging:{minor:10,state:'confirmed',source:'Fixture packing'},shipping:{minor:91,state:'confirmed',source:'Fixture postage'}}});
assert.deepEqual([money.status,money.netRevenueMinor,money.directCostsMinor,money.contributionMinor,money.marginPercent],['estimated',399,254,145,'36.34']);
console.log('Provider fixtures passed: history windows, signed deletion challenge, isolated custody, restricted SKU/pair handling, exposure budgets and ECLIPSE.');
