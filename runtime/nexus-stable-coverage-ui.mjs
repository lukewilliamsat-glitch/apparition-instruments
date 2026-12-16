import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import vm from 'node:vm';
const root=resolve(process.argv[2]),file=resolve(root,'admin/marketplace/workspace.mjs'),html=resolve(root,'admin/marketplace/index.html');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor: '+a);return s.replace(a,()=>b)};
let s=readFileSync(file,'utf8');
const original=' return {counts,namespaces,privacy,snapshotStable:value.snapshotStable,mayClose:false,mayActivate:false};';
const extended=String.raw` let stableEvidence;
 if(value.stableEvidence!==undefined){
  const source=value.stableEvidence,keys=['eligible','exact','usernameAgreement','sellerMismatch','identityMismatch','stableObserved','unavailable','matchingNotifications','pendingAtComparison'];
  if(!source||!['not-attempted','observed','permission-denied','rate-limited','unavailable','unverified','retired'].includes(source.status)||source.mayClose!==false||source.mayActivate!==false)throw Error('Stable identity response could not be verified.');
  const numbers=Object.fromEntries(keys.map(k=>[k,source[k]]));
  if(!Object.values(numbers).every(integer)||numbers.eligible>counts.exact||numbers.exact+numbers.unavailable!==numbers.eligible||
     numbers.usernameAgreement+numbers.sellerMismatch+numbers.identityMismatch!==numbers.exact||numbers.stableObserved>numbers.usernameAgreement||
     numbers.matchingNotifications>numbers.pendingAtComparison||(source.status!=='observed'&&numbers.exact!==0))
   throw Error('Stable identity response could not be verified.');
  stableEvidence={status:source.status,...numbers,mayClose:false,mayActivate:false};
 }
 return {counts,namespaces,privacy,snapshotStable:value.snapshotStable,...(stableEvidence?{stableEvidence}:{}),mayClose:false,mayActivate:false};`;
s=once(s,original,extended);
const anchor="    return 'Seller identity coverage report received. Review the evidence before any disposition.';\n   }),busy)));";
const controls=String.raw`    return 'Seller identity coverage report received. Review the evidence before any disposition.';
   }),busy),button('Verify stable buyer identifiers',()=>work(async()=>{
    resolutionCoverage=null;render();
    const result=resolutionCoverageView(await call('privacyStableIdentityCoverage'));
    if(!result.stableEvidence)throw Error('The temporary stable identifier check is not yet available.');
    resolutionCoverage={...result,observedAt:new Date().toISOString()};
    return 'Stable identifier evidence report received. Review the separate provider status and counts.';
   }),busy)));
  content.append(el('p','The stable identifier check uses the temporary eBay Trading read for already verified orders only. It may be unavailable under existing seller permissions; no permission expansion is attempted.'));`;
s=once(s,anchor,controls);
const reportAnchor="   const report=el('textarea');report.readOnly=true;";
const report=String.raw`   if(resolutionCoverage.stableEvidence){
    const v=resolutionCoverage.stableEvidence;
    const labels={'not-attempted':'No eligible records',observed:'Provider response verified','permission-denied':'Existing consent did not permit this read','rate-limited':'Provider rate limited this read',unavailable:'Provider read unavailable',unverified:'Provider response could not be verified',retired:'Temporary provider operation retired'};
    content.append(el('h3','Stable identifier evidence'),el('p',labels[v.status]),
     table(['Evidence','Count'],[['Eligible exact orders',v.eligible],['Exact Trading matches',v.exact],['Username agreement',v.usernameAgreement],['Seller mismatches',v.sellerMismatch],['Identity mismatches',v.identityMismatch],['Stable EIAS tokens observed',v.stableObserved],['Unavailable records',v.unavailable],['Matching notifications using stable tokens',v.matchingNotifications],['Pending at stable comparison',v.pendingAtComparison]]),
     el('p','This separate evidence read does not close notifications, change identity links or activate automations. A denied, unavailable or incomplete result is not a zero-match assurance.'));
   }
   const report=el('textarea');report.readOnly=true;`;
s=once(s,reportAnchor,report);
assert.equal((s.match(/call\('privacyStableIdentityCoverage'\)/g)||[]).length,1);
assert.equal((s.match(/call\('privacyIdentityCoverage'\)/g)||[]).length,1);
assert(s.includes("!row.canEnable&&!row.canAuthorize&&!row.enabled"),'Existing scoped activation repair must survive');
const start=s.indexOf('function resolutionCoverageView('),end=s.indexOf("const sections=['Overview'",start);
assert(start>=0&&end>start);
const check=vm.runInNewContext(s.slice(start,end)+'resolutionCoverageView');
const counts={orders:2,exact:1,unavailable:1,ambiguous:0,invalidReference:0,withoutIdentity:0,storedAgreement:1,missingStoredKeys:0,newKeys:0,storedKeysNotObserved:0};
const sample={counts,namespaces:{id:0,username:1,eias:0},privacy:{pending:100,observedMatches:0,recordedMatches:0},snapshotStable:true,mayClose:false,mayActivate:false};
assert.equal(check(sample).stableEvidence,undefined);
const stable={status:'observed',eligible:1,exact:1,usernameAgreement:1,sellerMismatch:0,identityMismatch:0,stableObserved:1,unavailable:0,matchingNotifications:0,pendingAtComparison:100,mayClose:false,mayActivate:false,unexpectedIdentity:'not displayed'};
assert.equal(check({...sample,stableEvidence:stable}).stableEvidence.stableObserved,1);assert(!JSON.stringify(check({...sample,stableEvidence:stable})).includes('not displayed'));
for(const bad of [{...stable,mayClose:true},{...stable,mayActivate:true},{...stable,stableObserved:2},{...stable,status:'permission-denied'}])assert.throws(()=>check({...sample,stableEvidence:bad}));
assert.equal(check({...sample,stableEvidence:{...stable,status:'permission-denied',exact:0,usernameAgreement:0,stableObserved:0,unavailable:1}}).stableEvidence.status,'permission-denied');
writeFileSync(file,s);
const h=readFileSync(html,'utf8');
writeFileSync(html,once(h,'workspace.mjs?build=nexus-resolution-coverage','workspace.mjs?build=nexus-stable-coverage'));
console.log('Stable evidence UI: independent explicit invocation, existing coverage preserved, bounded aggregate fields, denied-status distinction and no private data display passed.');
