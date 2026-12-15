import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const read=p=>readFileSync(resolve(root,p),'utf8'),write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);return s.replace(a,()=>b)};
function advertisingReview(evidence){
 const labels={
 'seller-link-missing':'Verify the seller and exact order link in Marketplace.',
 'source-identity-missing':'Locate the original signed advertising transaction reference.',
 'amount-or-category-unresolved':'Review the recorded advertising charge type, direction and amount.',
 'duplicate-or-bounded-identity':'Review duplicate or invalid transaction references.',
 'duplicate-or-invalid-identity':'Review duplicate or invalid transaction references.',
 'source-not-retained':'Retrieve the original signed finance transaction.',
 'source-conflict':'Compare conflicting provider observations before applying any change.',
 'attribution-unverified':'Retrieve signed evidence with an explicit order or verified line identity.',
 'source-amount-or-direction-unresolved':'Review the signed amount, charge type and debit direction.',
 'source-reused':'Review the transaction cited by multiple orders.',
 'saved-amount-mismatch':'Compare the saved amount with the linked signed transactions.',
 'credit-relationship-and-completeness-unverified':'Review advertising credits and their original charges; net fee is not confirmed.'
 };
 if(!evidence||!['review','linked-amount'].includes(evidence.status))return null;
 const reasons=[...new Set((Array.isArray(evidence.reasons)?evidence.reasons:[]).map(r=>labels[r]||'Review unresolved provider evidence.'))];
 if(evidence.status==='linked-amount')reasons.push('Charge attribution is linked, but full fee and credit coverage is not verified.');
 if(!reasons.length)reasons.push('Review signed provider evidence before confirming contribution.');
 return {status:evidence.status,reasons,linked:Number.isSafeInteger(evidence.linkedFees)?evidence.linkedFees:null,signed:Number.isSafeInteger(evidence.signedFees)?evidence.signedFees:null,linkedMinor:Number.isSafeInteger(evidence.linkedMinor)?evidence.linkedMinor:null,creditCount:Number.isSafeInteger(evidence.creditEvidence?.observations)?evidence.creditEvidence.observations:null};
}
write('admin/orders/reconciliation-review.mjs','export '+advertisingReview.toString()+'\n');
const nexus='admin/orders/nexus.mjs';
let s=read(nexus);
s="import {advertisingReview} from './reconciliation-review.mjs?build=nexus-wave6';\n"+s;
s=once(s,"return {adReview:row.advertisingEvidence?.status==='review',","return {advertisingReview:advertisingReview(row.advertisingEvidence),adReview:row.advertisingEvidence?.status==='review',");
s=once(s,"s.adReview?'Advertising under review · contribution withheld':''].filter(Boolean);","s.adReview?'Advertising under review · contribution withheld':'',...(s.advertisingReview?.reasons??[])].filter(Boolean);");
write(nexus,s);
const profit='admin/orders/profitability.mjs';s=read(profit);
s=once(s,"const primary=action(d,'Save financial record',()=>submit(),true),status=statusRegion(d);","const primary=action(d,'Save financial record',()=>submit(),true),status=statusRegion(d);\n const refresh=action(d,'Refresh current evidence',()=>{if(!edited&&!busy&&!loading&&!disposed&&snapshot?.record)void loadEvidence();});");
s=once(s,"inputs.rebuild();title.actions.append(primary);","inputs.rebuild();title.actions.append(primary,refresh);");
s=once(s,"primary.disabled=disabled||conflicts.length>0||!snapshot?.canSave||!c||!inputs.valid();","primary.disabled=disabled||conflicts.length>0||!snapshot?.canSave||!c||!inputs.valid();\n  refresh.disabled=edited||busy||loading||disposed||!snapshot?.record;");
s=once(s,"if(order.channel==='EBAY'&&effective.adReview)link('Review Marketplace evidence','/admin/marketplace/#sync-existing-orders');","if(order.channel==='EBAY'&&effective.advertisingReview){\n   const ad=effective.advertisingReview;\n   reconcile.append(element(d,'h3','Advertising reconciliation'),element(d,'p',ad.signed===null?'Signed charge coverage unavailable':ad.linked+' of '+ad.signed+' saved signed fee entries linked.'));\n   if(ad.linkedMinor!==null)reconcile.append(element(d,'p','Linked charge amount '+amount(ad.linkedMinor)+' — not a complete or net advertising fee.'));\n   if(ad.creditCount>0)reconcile.append(element(d,'p',ad.creditCount+' credit observation(s) require original-charge review.'));\n   for(const reason of ad.reasons)reconcile.append(element(d,'p',reason));\n   link('Review Marketplace evidence','/admin/marketplace/#sync-existing-orders');\n  }");
s=once(s,"message='Current evidence loaded. Saved history is unchanged.';","message=effective.advertisingReview?'Current evidence refreshed. Resolve the advertising review before treating contribution as final. Saved history is unchanged.':'Current evidence loaded. Saved history is unchanged.';");
write(profit,s);
// Refresh every exact local import of changed modules; do not touch storefront.
for(const [path,deps] of [['admin/orders/index.html',['app']],['admin/orders/app.mjs',['financial-order','nexus']],['admin/orders/financial-order.mjs',['profitability']],['admin/orders/profitability.mjs',['nexus']],['admin/marketplace/workspace.mjs',['nexus']]]){
 let src=read(path);for(const dep of deps){const re=new RegExp('('+dep+'\\.mjs)\\?build=[\\w-]+','g');const before=src;src=src.replace(re,'$1?build=nexus-wave6');assert.notEqual(src,before,path+' '+dep);}write(path,src);
}
const {advertisingReview:review}=await import(pathToFileURL(resolve(root,'admin/orders/reconciliation-review.mjs')).href);
assert.deepEqual(review({status:'review',reasons:['seller-link-missing','seller-link-missing','source-not-retained'],signedFees:2,linkedFees:0,linkedMinor:null}).reasons,['Verify the seller and exact order link in Marketplace.','Retrieve the original signed finance transaction.']);
assert.equal(review({status:'not-applicable'}),null);
assert.equal(review({status:'linked-amount',linkedFees:1,signedFees:1,linkedMinor:0}).linkedMinor,0);
assert.match(review({status:'linked-amount'}).reasons[0],/not verified/);
assert.equal(review({status:'review',creditEvidence:{observations:2}}).creditCount,2);
assert.equal(review({status:'review',reasons:['unknown-code']}).reasons[0],'Review unresolved provider evidence.');
console.log('Advertising review reasons, exact coverage and zero-vs-unknown passed; evidence refresh cannot replace unsaved edits.');
