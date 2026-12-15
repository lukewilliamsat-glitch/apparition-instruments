import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),mode=process.argv[3],f=resolve(root,'handler.mjs');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor: '+a);return s.replace(a,()=>b)};
let s=readFileSync(f,'utf8');
if(mode==='interactive'){
 s=once(s,"    const automation=current.automation.map(a=>({...a,canAuthorize:!a.enabled&&!a.canEnable&&env==='production'&&!!userAuth&&!trustedJob&&configured&&c.activation&&compliance.pending===0&&!!account.subject&&Date.parse(account.expiresAt)>clock()&&['Order import','Financial reconciliation'].includes(a.operation)&&(a.operation!=='Order import'||Number.isFinite(c.cutover)&&c.cutover<clock())}));","    const automation=current.automation.map(a=>{\n     if(!['Order import','Financial reconciliation'].includes(a.operation))return {...a,canAuthorize:false};\n     const source=current.automation.find(x=>x.operation===(a.operation==='Order import'?'Order retrieval':'Financial retrieval'));\n     const reason=env!=='production'||!userAuth||trustedJob?'Signed-in production Admin required.':!configured?'Connection or privacy configuration requires review.':compliance.pending!==0?'Pending privacy review.':!account.subject||Date.parse(account.expiresAt)<=clock()?'Current seller consent required.':a.operation==='Order import'&&(!Number.isFinite(c.cutover)||c.cutover>=clock())?'Import cutover is not configured.':!source?.enabled||source.failures!==0||!Number.isFinite(Date.parse(source.last_success))||Date.parse(source.last_success)>clock()||clock()-Date.parse(source.last_success)>7200000?'A successful recent retrieval is required.':null;\n     return {...a,canAuthorize:!a.enabled&&!a.canEnable&&reason===null,authorizationReason:reason};\n    });");
 s=once(s,"!['Order import','Financial reconciliation'].includes(operation)||!configured||!c.activation||compliance.pending!==0","!['Order import','Financial reconciliation'].includes(operation)||!configured||compliance.pending!==0");
}else if(mode==='worker'){
 s=once(s,"trustedJob?.operation!=='Financial reconciliation'||!id.test(body.job??'')||!configured||!c.activation||compliance.pending!==0","trustedJob?.operation!=='Financial reconciliation'||!id.test(body.job??'')||!configured||compliance.pending!==0");
 s=once(s,"trustedJob?.operation!=='Order import'||!id.test(body.job??'')||!configured||!c.activation||compliance.pending!==0","trustedJob?.operation!=='Order import'||!id.test(body.job??'')||!configured||compliance.pending!==0");
}else throw Error('Expected interactive or worker');
// The old general commercial switch continues to protect the legacy actions.
// The two leased local operations require their own real Admin grant, current
// setting, retrieval proof, seller and privacy evidence; the scheduler/SQL
// command is authoritative. No additional provider-write scope is introduced.
assert.ok(s.includes("if(env==='production'&&['import','financeApply'].includes(action)&&!c.activation)"));
writeFileSync(f,s);
console.log('Separate explicit local scope from legacy broad commercial approval: '+mode);
