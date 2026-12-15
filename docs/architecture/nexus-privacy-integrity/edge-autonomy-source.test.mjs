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

 // Actual financial source: frozen acquisition costs, signed evidence, replay and conflict.
 const {orderSnapshot,buildSyncChange}=await load('marketplace116a-jobs/autonomy-manual-sync.mjs');
 const {providerAdUnchanged}=await load('marketplace116a-jobs/d4d-guards.mjs');
 const {mappingFor,dispatchPayload}=await load('marketplace116a-jobs/autonomy-orders.mjs');
 const snapshot=orderSnapshot(raw,selected[0].row,[],false);
 const local={total:849,subtotal:749,postage:100,currency:'GBP',items:proof.order.items,status:'pending',payment:'paid',refund:0};
 const startDoc=structuredClone(proof.document);startDoc.fees=[];
 const book={document:startDoc,revision:1,orderBasisHash:'fixture-basis',orderBasisMatches:true};
 const recorded={weighted:[{line_index:0,component_id:'fixture-component',quantity:1,unit_micro:400000}]};
 const sale={id:'fixture-sale',ref:raw.orderId,type:'Transaction fees',kind:'SALE',direction:'CREDIT',amount:24};
 const label={id:'fixture-label',ref:raw.orderId,type:'Postage',kind:'SHIPPING_LABEL',direction:'DEBIT',amount:100};
 const ad={id:'fixture-ad',ref:raw.orderId,type:'Ad fee',kind:'NON_SALE_CHARGE',feeType:'AD_FEE',direction:'DEBIT',amount:15,d4Proof:{state:'direct',refs:[raw.orderId]}};
 const change=(evidence,complete=true,b=book)=>buildSyncChange({local,provider:snapshot,book:b,recorded,complete,evidence});
 const accepted=change([sale,label,ad]);
 assert(accepted.document,'financial fixture must produce change');
 assert.equal(accepted.document.lines[0].unitCostMicro,400000);
 assert.equal(accepted.document.lines[0].costState,'confirmed');
 assert.equal(accepted.document.fees.find(x=>x.category==='marketplace')?.actualMinor,24);
 assert.equal(accepted.document.costs.shipping.minor,100);
 assert.equal(accepted.document.feesComplete,false);
 assert(providerAdUnchanged(startDoc,accepted.document));
 assert.deepEqual(change([sale,{...sale},label,{...label},ad,{...ad}]).document,accepted.document);
 const repeat=change([sale,label,ad],true,{...book,document:accepted.document});
 assert(!repeat.document||JSON.stringify(repeat.document)===JSON.stringify(accepted.document));
 for(const e of [[sale,{...sale,amount:25},label],[sale,{...sale,ref:'OtherOrder'},label],[sale,label,{...label,amount:200}],[sale,{...label,id:''}],[sale,{...label,d4Conflict:true}]]){
  const held=change(e);const doc=held.document??startDoc;
  assert(held.outcome.issues.some(x=>x.includes('Conflicting or incomplete signed transaction identity')));
  assert(!doc.fees.some(x=>x.category==='marketplace'));
  assert.equal(doc.costs.shipping.minor,startDoc.costs.shipping.minor);
 }
 const incomplete=change([sale,label],false);assert.equal(incomplete.document.lines[0].costState,'confirmed');
 assert.equal(incomplete.document.fees.length,0);assert.equal(incomplete.document.feesComplete,false);
 const mapping={listing:'123456789012',sku:'fixture-cap',kind:'component',target:'fixture-component',active:true};
 assert.equal(mappingFor(raw.lineItems[0],overview.catalogue,[mapping]).id,'fixture-component');
 assert.equal(mappingFor(raw.lineItems[0],overview.catalogue,[mapping,{...mapping,target:'other'}]).issue,'Ambiguous seller SKU or variation mapping');
 const line={lineItemId:'FixtureLine1',quantity:1};
 const shipping=dispatchPayload([line],'ROYAL_MAIL','FIXTURETRACK',new Date(now).toISOString());
 assert.deepEqual(shipping.lineItems,[line]);assert.equal(shipping.trackingNumber,'FIXTURETRACK');
 assert.throws(()=>dispatchPayload([line,{...line}],null,null,new Date(now).toISOString()),/Duplicate dispatch lines/);
 assert.throws(()=>dispatchPayload([line],'ROYAL_MAIL',null,new Date(now).toISOString()),/Carrier and tracking/);
 console.log('Actual commercial helper acceptance: frozen acquisition, signed fees/postage, exact replay, five conflicting transaction holds, incomplete evidence, ambiguous mapping and duplicate dispatch rejection passed');
 const hash=s=>createHash('sha256').update(s).digest('hex');
 console.log('EDGE_SOURCE_SEAL '+JSON.stringify({versions:data.versions,originals:Object.fromEntries(Object.entries(data.originals).map(([k,v])=>[k,hash(v)])),replacements:Object.fromEntries(Object.entries(data.replacements).map(([k,v])=>[k,hash(v)]))}));
 console.log('Actual Edge import proof passed: typed identity parity, stable replay, eight changed-order/identity denials, case normalization, duplicate/existing/matched-stock/cutover holds; unknown cost and fee remain unknown');
}finally{await rm(dir,{recursive:true,force:true});}
