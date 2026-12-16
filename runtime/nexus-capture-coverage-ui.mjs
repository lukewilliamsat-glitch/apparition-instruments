import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import vm from 'node:vm';
const root=resolve(process.argv[2]),file=resolve(root,'admin/marketplace/workspace.mjs'),html=resolve(root,'admin/marketplace/index.html');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor: '+a);return s.replace(a,()=>b)};
let s=readFileSync(file,'utf8');
s=once(s,"  stableEvidence={status:source.status,...numbers,mayClose:false,mayActivate:false};","  if(source.savedKeyConflicts!==undefined&&(!integer(source.savedKeyConflicts)||source.savedKeyConflicts>numbers.exact))throw Error('Invalid saved identity conflict count');\n  stableEvidence={status:source.status,...numbers,...(source.savedKeyConflicts!==undefined?{savedKeyConflicts:source.savedKeyConflicts}:{}),mayClose:false,mayActivate:false};");
const old=" return {counts,namespaces,privacy,snapshotStable:value.snapshotStable,...(stableEvidence?{stableEvidence}:{}),mayClose:false,mayActivate:false};";
const next=String.raw` let captureEvidence;
 if(value.captureEvidence!==undefined){
  const v=value.captureEvidence;
  if(!v||!stableEvidence||!['captured','privacy-match-held'].includes(v.status)||v.mayClose!==false||v.mayActivate!==false||
   ![v.eligible,v.inserted,v.matchingNotifications].every(integer)||v.eligible!==stableEvidence.eligible||v.inserted>v.eligible||
   (v.status==='captured'&&v.matchingNotifications!==0)||(v.status==='privacy-match-held'&&(v.inserted!==0||v.matchingNotifications===0)))
   throw Error('Stable linkage receipt could not be verified.');
  captureEvidence={status:v.status,eligible:v.eligible,inserted:v.inserted,matchingNotifications:v.matchingNotifications,mayClose:false,mayActivate:false};
 }
 return {counts,namespaces,privacy,snapshotStable:value.snapshotStable,...(stableEvidence?{stableEvidence}:{}),...(captureEvidence?{captureEvidence}:{}),mayClose:false,mayActivate:false};`;
s=once(s,old,next);
s=once(s,"    return 'Stable identifier evidence report received. Review the separate provider status and counts.';\n   }),busy)));",String.raw`    return 'Stable identifier evidence report received. Review the separate provider status and counts.';
   }),busy),button('Save verified stable identity links',()=>{
    if(!window.confirm('Save freshly verified pseudonymous EIAS links for the complete eligible order scope? Existing links are preserved. No privacy case will be closed and no automation activated.'))return;
    return work(async()=>{
     resolutionCoverage=null;render();
     const result=resolutionCoverageView(await call('privacyCaptureStableIdentity'));
     if(!result.captureEvidence)throw Error('The verified linkage capture is not yet available.');
     resolutionCoverage={...result,observedAt:new Date().toISOString()};
     return result.captureEvidence.status==='captured'?'Verified stable links saved. Privacy cases remain open.':'Matching notification detected; no links written. Review required.';
    });
   },busy)));`);
s=once(s,"   const report=el('textarea');report.readOnly=true;",String.raw`   if(resolutionCoverage.captureEvidence){
    const v=resolutionCoverage.captureEvidence;
    content.append(el('h3','Verified stable linkage receipt'),el('p',v.status==='captured'?'Fresh provider-backed linkage saved; existing links preserved.':'Privacy match held; no links saved.'),
     table(['Evidence','Count'],[['Eligible orders',v.eligible],['New stable links',v.inserted],['Matching notifications',v.matchingNotifications]]),
     el('p','Snapshot stability refers to the read before capture. Case disposition and activation remain held.'));
   }
   const report=el('textarea');report.readOnly=true;`);
assert.equal((s.match(/call\('privacyCaptureStableIdentity'\)/g)||[]).length,1);
assert.equal((s.match(/call\('privacyStableIdentityCoverage'\)/g)||[]).length,1);
assert.equal((s.match(/call\('privacyIdentityCoverage'\)/g)||[]).length,1);
const start=s.indexOf('function resolutionCoverageView('),end=s.indexOf("const sections=['Overview'",start);assert(start>=0&&end>start);
const check=vm.runInNewContext(s.slice(start,end)+'resolutionCoverageView');
const counts={orders:2,exact:1,unavailable:1,ambiguous:0,invalidReference:0,withoutIdentity:0,storedAgreement:1,missingStoredKeys:0,newKeys:0,storedKeysNotObserved:0};
const sample={counts,namespaces:{id:0,username:1,eias:0},privacy:{pending:100,observedMatches:0,recordedMatches:0},snapshotStable:true,mayClose:false,mayActivate:false};
const stable={status:'observed',eligible:1,exact:1,usernameAgreement:1,sellerMismatch:0,identityMismatch:0,stableObserved:1,unavailable:0,matchingNotifications:0,pendingAtComparison:100,savedKeyConflicts:0,mayClose:false,mayActivate:false};
const receipt={status:'captured',eligible:1,inserted:1,matchingNotifications:0,mayClose:false,mayActivate:false,privateField:'not displayed'};
assert.equal(check(sample).captureEvidence,undefined);
assert.equal(check({...sample,stableEvidence:stable,captureEvidence:receipt}).captureEvidence.inserted,1);
assert(!JSON.stringify(check({...sample,stableEvidence:stable,captureEvidence:receipt})).includes('not displayed'));
for(const bad of [{...receipt,mayClose:true},{...receipt,mayActivate:true},{...receipt,inserted:2},{...receipt,status:'privacy-match-held'}])assert.throws(()=>check({...sample,stableEvidence:stable,captureEvidence:bad}));
assert.equal(check({...sample,stableEvidence:stable,captureEvidence:{...receipt,status:'privacy-match-held',inserted:0,matchingNotifications:1}}).captureEvidence.status,'privacy-match-held');
writeFileSync(file,s);writeFileSync(html,once(readFileSync(html,'utf8'),'workspace.mjs?build=nexus-stable-coverage','workspace.mjs?build=nexus-capture-coverage'));
console.log('Capture UI: explicit confirmed write, legacy read-only controls intact, aggregate-only receipts and invalid-state rejection passed.');
