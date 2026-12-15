import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const data=JSON.parse(await readFile(new URL('./edge-autonomy-source-candidate.json',import.meta.url),'utf8'));
const dir=await mkdtemp(join(tmpdir(),'nexus-edge-fixture-'));
try{
 for(const [name,source] of Object.entries({...data.originals,...data.replacements})){
  assert(/^(marketplace116|marketplace116a-jobs)\/[a-z0-9-]+\.mjs$/.test(name));
  const f=join(dir,name);await mkdir(dirname(f),{recursive:true});await writeFile(f,source);
 }
 // Marketplace and scheduled workers use exactly the same typed identity implementation.
 await writeFile(join(dir,'marketplace116/provider-json.mjs'),data.originals['marketplace116a-jobs/provider-json.mjs']);
 const load=name=>import(pathToFileURL(join(dir,name)).href);
 const a=await load('marketplace116/deletion.mjs'),b=await load('marketplace116a-jobs/deletion.mjs');
 const {chooseNew,makeProof}=await load('marketplace116a-jobs/autonomy-import-plan.mjs');
 const salt='fixture_salt_not_a_real_secret_000001',job='00000000-0000-4000-8000-000000000005';
 const now=Date.parse('2026-12-15T12:00:00Z'),cutover=now-86400000*2;
 const gb=value=>({currency:'GBP',value:String(value)});
 const buyer={userId:'FixtureID',username:'FixtureUser',eiasToken:'FixtureLegacy'};
 const raw={orderId:'FixtureOrder1',legacyOrderId:'FixtureLegacy1',creationDate:new Date(now-3600000).toISOString(),
   buyer,orderPaymentStatus:'PAID',orderFulfillmentStatus:'NOT_STARTED',cancelStatus:{cancelState:'NONE_REQUESTED'},
   lineItems:[{lineItemId:'FixtureLine1',legacyItemId:'123456789012',title:'Synthetic component',sku:'FIXTURE-CAP',quantity:1,lineItemFulfillmentStatus:'NOT_STARTED',lineItemCost:gb('7.49')}],
   pricingSummary:{total:gb('8.49'),priceSubtotal:gb('7.49'),deliveryCost:gb('1.00'),priceDiscount:gb('0.00'),tax:gb('0.00')},
   paymentSummary:{refunds:[],payments:[{paymentStatus:'PAID',paymentDate:new Date(now-3600000).toISOString()}]},
   fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Fixture Recipient',contactAddress:{addressLine1:'Synthetic Road',city:'Fixture City',postalCode:'ZZ1 1ZZ',countryCode:'GB'}}}}]};
 const overview={catalogue:[{listing:'123456789012',sku:'FIXTURE-CAP',target:'fixture-component',units:1}],mappings:[]};
 const clone=()=>structuredClone(raw);
 assert.deepEqual(a.buyerHashes(salt,buyer),b.buyerHashes(salt,buyer));
 const selected=chooseNew([raw],[],overview,cutover,now);assert.equal(selected.length,1);
 const proof=makeProof(selected[0],clone(),overview,cutover,now,job,salt);
 assert(proof,'stable identity must produce proof');
 assert.deepEqual(proof.keys,a.buyerHashes(salt,buyer));assert.equal(proof.keys.length,3);
 assert.equal(proof.order.externalReference,raw.orderId);assert.equal(proof.document.feesComplete,false);
 assert(proof.document.fees.some(f=>f.category==='marketplace'&&f.state==='unknown'&&f.actualMinor===null));
 assert(proof.document.lines.every(l=>l.costState==='unknown'&&l.unitCostMicro===null));
 const replay=makeProof(selected[0],clone(),overview,cutover,now,job,salt);assert.deepEqual(proof,replay);
 for(const change of [
   x=>{x.buyer.userId='DifferentID'},
   x=>{x.buyer.username='DifferentUser'},
   x=>{delete x.buyer.eiasToken},
   x=>{x.buyer={}},
   x=>{x.buyer.eiasToken='DifferentLegacy'},
   x=>{x.pricingSummary.total=gb('9.49')},
   x=>{x.fulfillmentStartInstructions[0].shippingStep.shipTo.contactAddress.postalCode='ZZ2 2ZZ'},
   x=>{x.cancelStatus.cancelState='CANCEL_REQUESTED'}
 ]){const x=clone();change(x);assert.equal(makeProof(selected[0],x,overview,cutover,now,job,salt),null);}
 const lower=clone();lower.buyer.username='fixtureuser';assert(makeProof(selected[0],lower,overview,cutover,now,job,salt));
 assert.equal(chooseNew([raw,clone()],[],overview,cutover,now).length,0);
 assert.equal(chooseNew([raw],[{external_reference:raw.legacyOrderId}],overview,cutover,now).length,0);
 const matched={...overview,catalogue:[{...overview.catalogue[0],units:2}]};assert.equal(chooseNew([raw],[],matched,cutover,now).length,0);
 assert.equal(chooseNew([raw],[],overview,now,now).length,0);
 const hash=s=>createHash('sha256').update(s).digest('hex');
 console.log('EDGE_SOURCE_SEAL '+JSON.stringify({versions:data.versions,originals:Object.fromEntries(Object.entries(data.originals).map(([k,v])=>[k,hash(v)])),replacements:Object.fromEntries(Object.entries(data.replacements).map(([k,v])=>[k,hash(v)]))}));
 console.log('Actual Edge import proof passed: typed identity parity, stable replay, eight changed-order/identity denials, case normalization, duplicate/existing/matched-stock/cutover holds; unknown cost and fee remain unknown');
}finally{await rm(dir,{recursive:true,force:true});}
