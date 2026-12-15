import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import vm from 'node:vm';
const root=resolve(process.argv[2]),file=resolve(root,'admin/marketplace/workspace.mjs'),html=resolve(root,'admin/marketplace/index.html');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor: '+a);return s.replace(a,()=>b)};
let s=readFileSync(file,'utf8');
const helper=String.raw`function resolutionCoverageView(value){
 const countKeys=['orders','exact','unavailable','ambiguous','invalidReference','withoutIdentity','storedAgreement','missingStoredKeys','newKeys','storedKeysNotObserved'];
 const integer=v=>Number.isSafeInteger(v)&&v>=0;
 if(!value||!value.counts||!value.namespaces||!value.privacy||value.mayClose!==false||value.mayActivate!==false||typeof value.snapshotStable!=='boolean')throw Error('Identity coverage response could not be verified.');
 const counts=Object.fromEntries(countKeys.map(k=>[k,value.counts[k]]));
 const namespaces=Object.fromEntries(['id','username','eias'].map(k=>[k,value.namespaces[k]]));
 const privacy=Object.fromEntries(['pending','observedMatches','recordedMatches'].map(k=>[k,value.privacy[k]]));
 if(![...Object.values(counts),...Object.values(namespaces),...Object.values(privacy)].every(integer)||counts.orders>100||
    counts.exact+counts.unavailable+counts.ambiguous+counts.invalidReference!==counts.orders||
    Object.entries(counts).some(([k,v])=>k!=='orders'&&v>counts.orders)||
    Object.values(namespaces).some(v=>v>counts.exact)||privacy.observedMatches>privacy.pending||privacy.recordedMatches>privacy.pending)
  throw Error('Identity coverage response could not be verified.');
 return {counts,namespaces,privacy,snapshotStable:value.snapshotStable,mayClose:false,mayActivate:false};
}
`;
const render=String.raw`  content.append(el('h3','Seller identity coverage'),
   el('p','Read-only comparison of saved eBay orders against the connected seller account. No privacy cases are closed and no order or financial records are changed.'),
   group(button('Verify seller identity coverage',()=>work(async()=>{
    resolutionCoverage=null;render();
    const result=resolutionCoverageView(await call('privacyIdentityCoverage'));
    resolutionCoverage={...result,observedAt:new Date().toISOString()};
    return 'Seller identity coverage report received. Review the evidence before any disposition.';
   }),busy)));
  if(resolutionCoverage){
   const {counts:c,namespaces:n,privacy:p,snapshotStable,observedAt}=resolutionCoverage;
   content.append(el('p','Observed '+stamp(observedAt)+(snapshotStable?' — saved order inventory unchanged during this read.':' — saved inventory changed during this read; repeat before relying on the report.')),
    table(['Evidence','Count'],[
     ['Saved eBay orders',c.orders],['Exact provider matches',c.exact],['Unavailable provider records',c.unavailable],
     ['Ambiguous references',c.ambiguous],['Invalid references',c.invalidReference],['Matched orders without typed identity',c.withoutIdentity],
     ['Stored identity agrees',c.storedAgreement],['Matched orders without saved keys',c.missingStoredKeys],
     ['Orders with additional observed keys',c.newKeys],['Orders with stored keys not observed',c.storedKeysNotObserved],
     ['Provider user ID present',n.id],['Provider username present',n.username],['Provider legacy token present',n.eias],
     ['Pending notifications',p.pending],['Matching observed identifiers',p.observedMatches],['Recorded matching notifications',p.recordedMatches]
    ]),
    el('p','Order evidence only: other data stores, notification provenance and retention policy still need verification. Zero matches is not a closure decision.'));
   const report=el('textarea');report.readOnly=true;report.rows=8;report.setAttribute('aria-label','Aggregate coverage report to copy');report.value=JSON.stringify(resolutionCoverage,null,2);
   content.append(el('p','Copy this aggregate report for engineering review (no order references, buyer identities or hashes).'),report);
  }
`;
s=once(s,"const sections=['Overview'",helper+"const sections=['Overview'");
s=once(s,"let privacyRows=null,privacyTriage=null,settingsState=null,settingsUnavailable=false;","let privacyRows=null,privacyTriage=null,settingsState=null,settingsUnavailable=false,resolutionCoverage=null;");
s=once(s,"  const loadCases=async()=>{",render+"  const loadCases=async()=>{");
s=once(s,"overview=null;privacyRows=null;privacyTriage=null;settingsState=null;","overview=null;privacyRows=null;privacyTriage=null;resolutionCoverage=null;settingsState=null;");
assert.equal((s.match(/call\('privacyIdentityCoverage'\)/g)||[]).length,1);
assert(s.includes("!row.canEnable&&!row.canAuthorize&&!row.enabled"),'Existing scoped activation repair must survive');
const check=vm.runInNewContext(helper+'resolutionCoverageView');
const keys=['orders','exact','unavailable','ambiguous','invalidReference','withoutIdentity','storedAgreement','missingStoredKeys','newKeys','storedKeysNotObserved'];
const counts=Object.fromEntries(keys.map(k=>[k,0]));Object.assign(counts,{orders:2,exact:1,unavailable:1,storedAgreement:1});
const sample={counts,namespaces:{id:1,username:1,eias:0},privacy:{pending:100,observedMatches:0,recordedMatches:0},snapshotStable:true,mayClose:false,mayActivate:false,privateUnexpected:'not displayed'};
const accepted=check(sample);assert.equal(accepted.counts.exact,1);assert(!JSON.stringify(accepted).includes('not displayed'));
for(const bad of [{...sample,mayClose:true},{...sample,mayActivate:true},{...sample,counts:{...counts,exact:2}},{...sample,privacy:{...sample.privacy,observedMatches:-1}}])assert.throws(()=>check(bad));
writeFileSync(file,s);
const h=readFileSync(html,'utf8'),anchor='workspace.mjs?build=nexus-scoped-gates';
writeFileSync(html,once(h,anchor,'workspace.mjs?build=nexus-resolution-coverage'));
console.log('Exact live-parent overlay: explicit coverage invocation, aggregate validation, scope exclusions and activation repair preserved.');
