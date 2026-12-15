import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),read=p=>readFileSync(resolve(root,p),'utf8'),write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor mismatch: '+a);return s.replace(a,()=>b)};
const worklist=String.raw`
export function classify(order,summary){
 if(!summary)return ['unchecked'];
 if(summary.kind==='notApplicable')return ['excluded'];
 if(summary.identityMismatch||summary.error||summary.kind==='unavailable')return ['unavailable'];
 const c=summary.calculation;
 const tags=[];
 if(summary.savedRevision===0)tags.push('unsaved');
 if(summary.advertisingReview||summary.adReview)tags.push('advertising');
 if(c&&!Number.isSafeInteger(c.cogsMinor))tags.push('acquisition');
 if(c&&(!Number.isSafeInteger(c.fulfilmentCosts?.shipping)||!Number.isSafeInteger(c.fulfilmentCosts?.packaging)))tags.push('fulfilment');
 if(summary.kind==='review'||summary.kind==='unknown'||summary.kind==='partial'||summary.kind==='estimated'||!c)tags.push('review');
 return tags.length?tags:['ready'];
}
export function queueRows(orders,summaries,tests,archived){
 if(!(tests instanceof Set)||!(archived instanceof Set))return null;
 return orders.filter(o=>!tests.has(o.id)&&!archived.has(o.id)).map(order=>({order,summary:summaries.get(order.id),tags:classify(order,summaries.get(order.id))}));
}
const labels={all:'All outstanding',advertising:'Advertising',acquisition:'Acquisition',fulfilment:'Packing / postage',unsaved:'Unsaved record',review:'Other review / estimates',unavailable:'Unavailable / changed',unchecked:'Not checked'};
export function mountWorklist({root,el,path}){
 const box=el('section',undefined,'eclipse-finance'),title=el('h3','Financial reconciliation worklist'),status=el('p','Checking financial coverage…'),controls=el('div',undefined,'eclipse-actions'),select=el('select'),list=el('div'),more=el('button','Show more','button');
 select.setAttribute('aria-label','Reconciliation category');status.setAttribute('role','status');more.type='button';
 for(const [key,label] of Object.entries(labels)){const o=el('option',label);o.value=key;select.append(o);}
 controls.append(select,more);box.append(title,status,controls,list);root.append(box);
 let rows=null,limit=20,concealed=false;
 function paint(){
  list.replaceChildren();more.hidden=true;
  if(concealed||rows===null){status.textContent=concealed?'Sign in again to view reconciliation.':'Test/archive classification unavailable. Refresh Orders before reviewing.';return;}
  const outstanding=rows.filter(x=>!x.tags.includes('ready')&&!x.tags.includes('excluded'));
  const unchecked=outstanding.filter(x=>x.tags.includes('unchecked')).length;
  status.textContent=outstanding.length+' outstanding / unchecked of '+rows.length+' matching non-test, non-archived orders · '+unchecked+' not checked. Categories can overlap.';
  for(const opt of select.options){const n=opt.value==='all'?outstanding.length:outstanding.filter(x=>x.tags.includes(opt.value)).length;opt.textContent=labels[opt.value]+' ('+n+')';}
  const chosen=select.value==='all'?outstanding:outstanding.filter(x=>x.tags.includes(select.value));
  if(!chosen.length)list.append(el('p','No matching outstanding orders.'));
  for(const {order,summary,tags} of chosen.slice(0,limit)){
   const row=el('p'),a=el('a',order.reference);a.href=path('/admin/orders/?id='+encodeURIComponent(order.id));
   row.append(a,el('small',' · '+tags.map(k=>labels[k]||k).join(' · ')));
   if(summary?.advertisingReview?.reasons?.length)row.append(el('small',' · '+summary.advertisingReview.reasons[0]));
   list.append(row);
  }
  more.hidden=chosen.length<=limit;more.textContent='Show more ('+Math.min(limit,chosen.length)+' of '+chosen.length+')';
 }
 select.addEventListener('change',()=>{limit=20;paint()});more.addEventListener('click',()=>{limit+=20;paint()});
 return {update(value){if(concealed)return;rows=value;paint();},conceal(){concealed=true;rows=null;paint();controls.hidden=true;}};
}
`;
write('admin/orders/reconciliation-worklist.mjs',worklist);
let s=read('admin/orders/nexus.mjs');
s=once(s,"return {advertisingReview:","return {kind:row.kind,savedRevision:row.savedFinanceRevision,reason:row.reason??null,advertisingReview:");
s=once(s,"contribution:c?.contributionMinor??null,margin:c?.marginBps==null?null:","contribution:row.kind==='review'||row.kind==='unavailable'?null:c?.contributionMinor??null,margin:row.kind==='review'||row.kind==='unavailable'||c?.marginBps==null?null:");
s=once(s,"partial:c?.partialMinor==null?null:","partial:row.kind==='review'||row.kind==='unavailable'||c?.partialMinor==null?null:");
s=once(s,"const changed=!order||order.pricing.total!==row.total","const changed=!order||order.reference!==row.reference||order.pricing.total!==row.total");
s=once(s,"row.items?.length!==order.items.length||row.items?.some(","(row.kind!=='notApplicable'&&(row.items?.length!==order.items.length||row.items?.some(");
s=once(s,"x.lineTotal!==order.items[i].lineTotal);","x.lineTotal!==order.items[i].lineTotal)));");
s=once(s,"summary:changed?{status:'Order changed · reload'}:summary(row)","summary:changed?{status:'Requires attention',identityMismatch:true,reason:'Order changed · reload'}:summary(row)");
write('admin/orders/nexus.mjs',s);
s=read('admin/orders/summary-loader.mjs');
s=once(s,"if(!summary)return 'Not recorded';","if(!summary)return 'Not checked';\n if(summary.kind==='notApplicable')return 'Not applicable';\n if(summary.identityMismatch||summary.error||summary.kind==='unavailable')return 'Unavailable';\n if(summary.kind==='review')return 'Requires attention';\n if(summary.savedRevision===0)return 'Not recorded';");
s=once(s,"const repository=read();controller=repository;","const repository=read();controller=repository;let completed=0;");
s=once(s,"onRows(selected,enriched.records,enriched.complete);","onRows(selected,enriched.records,enriched.complete);completed+=selected.length;");
s=once(s,"onRows(ids,ids.map(orderId=>({orderId,attention:true})),false);","const remaining=ids.slice(completed);onRows(remaining,remaining.map(orderId=>({orderId,attention:true,summary:{status:'Unavailable',kind:'unavailable',error:true}})),false);");
s=once(s,"invalidate(){scope='';}","invalidate(){scope='';generation++;controller?.dispose();controller=null;}");
write('admin/orders/summary-loader.mjs',s);
s=read('admin/orders/app.mjs');
s="import {queueRows,mountWorklist} from './reconciliation-worklist.mjs?build=nexus-wave7';\n"+s;
s=once(s,"let financeFilter=null,financeLoad=null,financeMessage=null;","let financeFilter=null,financeLoad=null,financeMessage=null,reconciliationWorklist=null;");
s=once(s,"if(row.attention)return [row.orderId,{status:'Requires attention'}];","if(row.attention&&!row.summary)return [row.orderId,{status:'Unavailable',kind:'unavailable',error:true}];");
s=once(s,"{status:complete?'Not recorded':'Requires attention'}","{status:'Unavailable',kind:'unavailable',error:true}");
s=once(s,"'All orders','Complete','Estimated','Incomplete','Requires attention','Not recorded'","'All orders','Complete','Estimated','Incomplete','Requires attention','Not recorded','Not checked','Unavailable','Not applicable'");
s=once(s,"$('#order-rows').closest('.admin-table-scroll').before(section);","$('#order-rows').closest('.admin-table-scroll').before(section);\n  reconciliationWorklist=mountWorklist({root:section,el,path:deploymentPath});");
s=once(s,"financeLoad.addEventListener('click',()=>{summaryLoader.invalidate();void summaryLoader.load(financialRows.map(o=>o.id));});","financeLoad.addEventListener('click',()=>{summaryLoader.invalidate();orderFinancials.clear();render();});");
s=once(s,"orderFinancials.clear();librarySettings?.dispose();","orderFinancials.clear();reconciliationWorklist?.conceal();librarySettings?.dispose();");
s=once(s,"financialRows=rows;\n   queueMicrotask","financialRows=rows;\n   reconciliationWorklist?.update(queueRows(financialRows,orderFinancials,testOrderIds,archivedOrders));\n   queueMicrotask");
s=once(s,"./nexus.mjs?build=nexus-wave6","./nexus.mjs?build=nexus-wave7");
s=once(s,"./summary-loader.mjs?build=nexus-b1-integrity","./summary-loader.mjs?build=nexus-wave7");
write('admin/orders/app.mjs',s);
for(const path of ['admin/orders/index.html','admin/orders/profitability.mjs','admin/marketplace/workspace.mjs']){
 let t=read(path);const dep=path.endsWith('.html')?'app':'nexus';const re=new RegExp('('+dep+'\\.mjs)\\?build=[\\w-]+','g');const v=t.replace(re,'$1?build=nexus-wave7');assert.notEqual(v,t,path);write(path,v);
}
// Refresh profitability's transitive import without changing the editor's persistence contract.
s=read('admin/orders/financial-order.mjs');write('admin/orders/financial-order.mjs',once(s,'profitability.mjs?build=nexus-wave6','profitability.mjs?build=nexus-wave7'));
s=read('admin/orders/app.mjs');write('admin/orders/app.mjs',once(s,'financial-order.mjs?build=nexus-wave6','financial-order.mjs?build=nexus-wave7'));
const {classify,queueRows}=await import(pathToFileURL(resolve(root,'admin/orders/reconciliation-worklist.mjs')).href);
const {summary,register}=await import(pathToFileURL(resolve(root,'admin/orders/nexus.mjs')).href);
const {summaryState,createSummaryLoader}=await import(pathToFileURL(resolve(root,'admin/orders/summary-loader.mjs')).href);
const order={id:'1',reference:'AI-TEST',pricing:{total:100},channel:'EBAY',paymentStatus:'paid',refundedPence:0,items:[{productId:'x',quantity:1,sku:'x',lineTotal:100}]};
const raw={orderId:'1',reference:'AI-TEST',total:100,channel:'EBAY',payment:'paid',refund:0,items:order.items,kind:'review',savedFinanceRevision:1,advertisingEvidence:{status:'review',reasons:['attribution-unverified']},calculation:{cogsMinor:0,fulfilmentCosts:{packaging:12,shipping:91},contributionMinor:42,partialMinor:12,provisional:[],unknown:[]}};
const batch=await register({nexus:async()=>({records:[raw]}),dispose(){}},[order]).batch(['1']);
assert.equal(batch.records[0].summary.calculation.cogsMinor,0);assert.equal(batch.records[0].summary.contribution,null);assert.equal(batch.records[0].summary.partial,null);
assert.deepEqual(classify(order,batch.records[0].summary),['advertising','review']);
assert.deepEqual(classify(order,undefined),['unchecked']);
assert.deepEqual(classify(order,{kind:'unknown',savedRevision:0,calculation:{}}),['unsaved','acquisition','fulfilment','review']);
assert.deepEqual(classify(order,{kind:'notApplicable'}),['excluded']);
assert.equal(queueRows([order],new Map(),null,new Set()),null);assert.deepEqual(queueRows([order],new Map(),new Set(['1']),new Set()),[]);
assert.equal(summaryState(undefined),'Not checked');assert.equal(summaryState({kind:'unknown',savedRevision:0}),'Not recorded');
const bad=await register({nexus:async()=>({records:[{...raw,total:101}]}),dispose(){}},[order]).batch(['1']);assert.equal(bad.records[0].summary.identityMismatch,true);assert.equal(bad.records[0].summary.calculation,undefined);
let calls=[];const loader=createSummaryLoader({read:()=>({batch:async ids=>{if(ids.length<50)throw Error('fixture failure');return {records:ids.map(orderId=>({orderId})),complete:true}},dispose(){}}),onRows:(ids,rows,complete)=>calls.push([ids.length,complete]),onStatus(){}});
await loader.load(Array.from({length:51},(_,i)=>String(i)));assert.deepEqual(calls,[[50,true],[1,false]]);
console.log('Worklist categories, authenticated scope exclusions, review-cost preservation, identity mismatch, unknown vs zero, and partial batch failure verified.');
