import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const read=p=>readFileSync(resolve(root,p),'utf8'),write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);return s.replace(a,()=>b)};
const helper='admin/orders/cost-review.mjs';
function acquisitionReview(lines,traces=[]){
 return (Array.isArray(lines)?lines:[]).map((line,i)=>{
  const trace=traces.find(t=>t.line===i)||{};
  const amount=Number.isSafeInteger(line.unitCostMicro)&&Number.isSafeInteger(line.quantity)&&line.quantity>0&&line.costState!=='unknown'?Math.round(line.unitCostMicro*line.quantity/10000):null;
  const label=String(line.label||line.productId||'Order line '+(i+1));
  const state=amount===null?'unknown':line.costState==='estimated'?'estimated':'recorded';
  return {label,quantity:line.quantity,amount,state,source:trace.source||line.costSource||'No acquisition evidence',coverage:trace.coverage||null,materialOnly:Number.isSafeInteger(trace.materialOnlyMinor)?trace.materialOnlyMinor:null};
 });
}
function costCoverage(rows){
 const known=rows.filter(r=>r.amount!==null);
 return {lines:rows.length,known:known.length,estimated:known.filter(r=>r.state==='estimated').length,subtotal:known.length?known.reduce((s,r)=>s+r.amount,0):null};
}
write(helper,'export '+acquisitionReview.toString()+'\nexport '+costCoverage.toString()+'\n');
const file='admin/orders/profitability.mjs';
let s=read(file);
s="import {acquisitionReview,costCoverage} from './cost-review.mjs?build=nexus-wave5';\n"+s;
s=once(s,"const inputsHost=element(d,'div');","const inputsHost=element(d,'div'),reconcile=element(d,'section',null,'nocturne-panel');");
s=once(s,"let effective=null,revision=null,edited=false;","let effective=null,revision=null,edited=false,liveTraces=[];");
s=once(s,"panel.append(title.header,cards,columns,packing,review,inputsHost,status);","panel.append(title.header,cards,columns,packing,review,reconcile,inputsHost,status);");
s=once(s,"status.textContent=message;","paintReconciliation(money,amount);\n  status.textContent=message;");
s=once(s,"effective={...summary(row),shipping:row.document.costs.shipping.minor};","liveTraces=Array.isArray(row.acquisition)?row.acquisition:[];\n   effective={...summary(row),shipping:row.document.costs.shipping.minor};");
s=once(s," async function submit(){",String.raw` function paintReconciliation(money,amount){
  reconcile.replaceChildren();
  if(!effective||loading)return;
  const rows=acquisitionReview(draft.lines,liveTraces),coverage=costCoverage(rows);
  reconcile.append(element(d,'h3','Acquisition evidence'),element(d,'p',coverage.known+' of '+coverage.lines+' lines have landed-cost inputs · '+coverage.estimated+' estimated.'));
  if(coverage.known<coverage.lines&&coverage.subtotal!==null)reconcile.append(element(d,'p','Known line subtotal '+amount(coverage.subtotal)+' — incomplete, not total COGS.'));
  for(const row of rows){
   const state=row.state==='unknown'?'Missing landed cost':row.state==='estimated'?'Estimated · not sale-time proof':'Recorded';
   const detail=[row.label+' × '+row.quantity,amount(row.amount),state,row.source,row.coverage?'Pool coverage: '+row.coverage:'',row.materialOnly!==null?'Material only '+amount(row.materialOnly):''].filter(Boolean).join(' · ');
   reconcile.append(element(d,'p',detail));
  }
  const actions=element(d,'div',null,'nocturne-actions');
  const link=(label,path)=>{const a=element(d,'a',label,'button');a.href=deploymentPath(path);actions.append(a);};
  if(coverage.known<coverage.lines||coverage.estimated)link('Review IRONCLAD acquisition evidence','/admin/ironclad/');
  if(draft.costs.shipping.state==='unknown'||draft.costs.packaging.state==='unknown'||conflicts.some(x=>/QUARTERMASTER/i.test(x)))link('Review QUARTERMASTER evidence','/admin/quartermaster/?order='+encodeURIComponent(order.id));
  if(order.channel==='EBAY'&&effective.adReview)link('Review Marketplace evidence','/admin/marketplace/#sync-existing-orders');
  if(actions.childNodes.length)reconcile.append(actions);
  reconcile.append(element(d,'small','Current evidence is read-only until you explicitly save permitted edits. A current estimate is not a confirmed historical acquisition cost.'));
 }
 async function submit(){`);
write(file,s);
// Preserve exact earlier cost visibility release; refresh only the dependent module chain.
for(const [path,dep] of [['orders/index.html','app'],['orders/app.mjs','financial-order'],['orders/financial-order.mjs','profitability']]){
 const f='admin/'+path;write(f,once(read(f),dep+'.mjs?build=nexus-costs-v3',dep+'.mjs?build=nexus-wave5'));
}
const m=await import(pathToFileURL(resolve(root,helper)).href);
const rows=m.acquisitionReview([{label:'Known',quantity:2,unitCostMicro:400000,costState:'estimated'},{label:'Unknown',quantity:3,unitCostMicro:null,costState:'unknown'}],[{line:0,coverage:'partial',source:'fixture estimate'},{line:1,materialOnlyMinor:12}]);
assert.deepEqual(m.costCoverage(rows),{lines:2,known:1,estimated:1,subtotal:80});
assert.equal(rows[0].coverage,'partial');assert.equal(rows[1].amount,null);assert.equal(rows[1].materialOnly,12);
assert.equal(m.costCoverage([{amount:null}]).subtotal,null);
assert.equal(m.acquisitionReview([{quantity:1,unitCostMicro:0,costState:'confirmed'}])[0].amount,0);
assert.equal(m.acquisitionReview([{quantity:1,unitCostMicro:10000,costState:'unknown'}])[0].amount,null);
console.log('ECLIPSE reconciliation panel: line evidence, partial coverage, unknown vs zero, material-only distinction and current source preserved.');
