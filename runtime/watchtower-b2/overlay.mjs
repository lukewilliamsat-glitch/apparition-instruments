import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('./',import.meta.url)),root=process.argv[2];assert(root);
function replace(file,old,next){const path=join(root,file),s=readFileSync(path,'utf8');assert.equal(s.split(old).length,2,file+' anchor '+old.slice(0,60));writeFileSync(path,s.replace(old,()=>next));}
const app='admin/orders/app.mjs';
replace(app,"./watchtower-b-test-orders.mjs?build=watchtower-b1-hotfix","./watchtower-b-test-orders.mjs?build=watchtower-b2");
replace(app,"./order-retention.mjs?build=watchtower-b1-hotfix","./order-retention.mjs?build=watchtower-b2");
replace(app,"./financial-order.mjs?build=coronation122b","./financial-order.mjs?build=watchtower-b2");
replace(app,"  if(archivedOrders)mountOrderRetention({root:$('#detail-content'),order,\n   archived:archivedOrders.has(order.id),refresh,message:$('#order-message')});\n  if(testOrderIds)mountTestOrder({root:$('#detail-content'),order,marked:testOrderIds.has(order.id),refresh,message:$('#order-message')});",
"  const actions=el('details',undefined,'watchtower-order-actions');actions.append(el('summary','Order actions'+(testOrderIds?.has(order.id)?' · Test Order':'')));\n  if(archivedOrders)mountOrderRetention({root:actions,order,archived:archivedOrders.has(order.id),refresh,message:$('#order-message')});\n  else actions.append(el('p','Archive status unavailable. Refresh before changing this order.'));\n  if(testOrderIds&&['WEBSITE','DIRECT'].includes(order.channel))mountTestOrder({root:actions,order,marked:testOrderIds.has(order.id),refresh,message:$('#order-message')});\n  else actions.append(el('p',testOrderIds?'Test classification is restricted to Website and Direct orders.':'Test classification unavailable. Refresh before changing this order.'));\n  $('#detail-content').prepend(actions);");
replace(app,"if(testView&&archivedOrders?.has(order.id))","if(testOrderIds?.has(order.id))cell.append(el('small',' · Test Order'));if(testView&&archivedOrders?.has(order.id))");
replace('admin/orders/index.html','./app.mjs?build=watchtower-b1-hotfix','./app.mjs?build=watchtower-b2');
replace('admin/orders/index.html','</head>','<link rel="stylesheet" href="./watchtower-b2.css?build=watchtower-b2"></head>');
replace('admin/orders/financial-order.mjs','./profitability.mjs?build=coronation122b','./profitability.mjs?build=watchtower-b2');
const profit='admin/orders/profitability.mjs';
replace(profit,"cards.replaceChildren(metrics(d,'Profitability summary',[","cards.replaceChildren(profitMetrics(d,[");
replace(profit,"['Advertising fees',amount(ads)]","['Advertising fees',amount(ads),ads===null?'No verified advertising charge or zero-fee evidence. Review signed Marketplace finance sync.':'Recorded advertising evidence']");
replace(profit,"state+(qualifiers.length?' · '+qualifiers[0]:'')","state+(qualifiers.length?' · '+[...new Set(qualifiers)].join(' · '):'')");
const p=join(root,profit);
writeFileSync(p,readFileSync(p,'utf8')+`
function profitMetrics(d,rows){
 const group=element(d,'section',null,'watchtower-profit-metrics');group.setAttribute('aria-label','Profitability summary');
 for(const [label,value,detail] of rows){const card=element(d,'section',null,'watchtower-profit-card');
 card.append(element(d,'p',label),element(d,'strong',value));
 if(detail)card.append(element(d,'small',detail));
 group.append(card);}
 return group;
}
`);
const retention='admin/orders/order-retention.mjs';
replace(retention," section.append(button('Review test order deletion'"," if(['WEBSITE','DIRECT'].includes(order.channel))section.append(button('Review test order deletion'");
for(const name of ['watchtower-b-test-orders.mjs','watchtower-b2.css'])copyFileSync(join(here,name),join(root,'admin/orders',name));

const version='watchtower-b2-consistency';
for(const file of ['financial-projection.mjs','summary-acquisition.mjs'])copyFileSync(join(here,file),join(root,'admin/orders',file));
copyFileSync(join(here,'current-evidence.mjs'),join(root,'admin/omniscience/current-evidence.mjs'));
replace(app,"./summary-acquisition.mjs?build=eclipse122-legacy-cost","./summary-acquisition.mjs?build="+version);
replace(app,"./financial-order.mjs?build=watchtower-b2","./financial-order.mjs?build="+version);
replace(app,"   const summary=financeSummary(row.document,row.orderBasisMatches);","   const summary=row.summary||financeSummary(row.document,row.orderBasisMatches);");
replace(app,"   if(row.orderBasisMatches&&summary.contribution===null)","   if(!row.summary&&row.orderBasisMatches&&summary.contribution===null)");
replace(app,"  render();\n  if(!creating&&!aftercareView&&!attempts&&!testView)","  summaryLoader.invalidate();orderFinancials.clear();\n  render();\n  if(!creating&&!aftercareView&&!attempts&&!testView)");
replace('admin/orders/index.html','./app.mjs?build=watchtower-b2','./app.mjs?build='+version);
const detail='admin/orders/financial-order.mjs';
replace(detail,"./profitability.mjs?build=watchtower-b2","./profitability.mjs?build="+version);
replace(detail,"sourceItems:items,dispose,session","sourceItems:items,sourceBasis:basis,dispose,session");
replace(profit,"import {applyRecordedEvidence} from './evidence.mjs?build=eclipse122-legacy-cost';","import {resolveFinancialEvidence,summariseFinancialEvidence} from './financial-projection.mjs?build="+version+"';");
replace(profit,"const result=financeSummary(draft,snapshot?.record?.orderBasisMatches!==false),c=result.calculation;","const result=summariseFinancialEvidence(draft,snapshot?.record?.orderBasisMatches!==false,conflicts),c=result.calculation;");
replace(profit,"const partial=result.contribution===null?partialContribution(draft,c):null;","const partial=result.partial;");
replace(profit,"   const result=applyRecordedEvidence(draft,value,order);draft=result.document;missing=result.missing;conflicts=result.conflicts;\n   persistence.update(draft,!!financeSummary(draft).calculation);","   const result=resolveFinancialEvidence({order,record:snapshot.record,evidence:value,document:draft});draft=result.document;missing=result.missing;conflicts=result.conflicts;\n   if(result.derived)message='Current acquisition, packing and postage evidence applied for display. No manual save required; saved financial history is unchanged.';");
replace(profit,"primary.disabled=disabled||!snapshot?.canSave||!c||!inputs.valid();","primary.disabled=disabled||conflicts.length>0||!snapshot?.canSave||!c||!inputs.valid();");
replace('admin/omniscience/watchtower-repository.mjs','./current-evidence.mjs?build=watchtower-a','./current-evidence.mjs?build='+version);
replace('admin/omniscience/entry.mjs','./watchtower-repository.mjs?build=watchtower-a','./watchtower-repository.mjs?build='+version);
replace('admin/omniscience/index.html','./entry.mjs?build=watchtower-a','./entry.mjs?build='+version);
