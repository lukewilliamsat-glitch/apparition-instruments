import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=process.argv[2],here=fileURLToPath(new URL('.',import.meta.url));assert(root);
function patch(file,transform){const p=join(root,file),old=readFileSync(p,'utf8'),next=transform(old);assert.notEqual(next,old,file+' unchanged');writeFileSync(p,next);}
function replace(s,a,b){assert.equal(s.split(a).length,2,'Expected one match: '+a.slice(0,120));return s.replace(a,b);}
for(const [source,target] of [['current-evidence.mjs','admin/omniscience/current-evidence.mjs'],['report-repository.mjs','admin/omniscience/watchtower-repository.mjs'],['acquisition-coverage.mjs','admin/ironclad/acquisition-coverage.mjs']])copyFileSync(join(here,source),join(root,target));
patch('admin/omniscience/entry.mjs',s=>{
 s=replace(s,"from './repository.mjs?build=convergence92-report'","from './watchtower-repository.mjs?build=watchtower-a'");
 s=replace(s,"function orderRows(exporting=false){","function orderRows(exporting=false){\n const evidenceText=(v,c,kind)=>v==null?'Not available':display(v,c)+(kind?' · '+kind:'');");
 s=replace(s,"'Verified seller revenue','Verified contribution'];","'Verified seller revenue','Verified contribution','Current acquisition','Current contribution (basis)'];");
 s=replace(s,"display(r.state==='recorded'?r.calculation.contributionMinor:null,r.currency)];","display(r.state==='recorded'?r.calculation.contributionMinor:null,r.currency),evidenceText(r.currentEvidence?.acquisition,r.currency,r.currentEvidence?.acquisitionEstimated?'estimated':'recorded evidence'),evidenceText(r.currentEvidence?.contribution,r.currency,r.currentEvidence?.kind==='partial'?'partial · unresolved costs excluded':r.currentEvidence?.kind)];");
 s=replace(s,"'Verified seller revenue','Verified contribution'],orderRows());","'Verified seller revenue','Verified contribution','Current acquisition','Current contribution (basis)'],orderRows());");
 s=replace(s,"const details=e('details');details.open=detailExpanded;","const current=e('section');current.append(e('h2','Current order evidence'),e('p','Uses the same live acquisition, packaging and postage evidence as ECLIPSE. This read-only view does not alter saved records or verified totals. Partial contribution excludes unresolved costs and is never added to profit.'));\n const evidence=state.aggregate?.currentEvidence;\n if(evidence?.state==='loaded')table(current,'Current evidence by currency',['Currency','Orders','Acquisition covered','Estimated acquisition orders','Known acquisition subtotal','Complete contribution','Estimated contribution','Partial / unresolved'],evidence.groups.map(g=>[g.currency,g.orders,g.acquisitionKnown+' / '+g.orders,g.acquisitionEstimated,g.acquisitionKnown?money(g.acquisitionMinor,g.currency):'Not available',g.complete?money(g.completeMinor,g.currency)+' · '+g.complete+' orders':'Not available',g.estimated?money(g.estimatedMinor,g.currency)+' · '+g.estimated+' orders':'Not available',[g.partial+' partial',g.unknown+' unknown',g.review+' review',g.unavailable+' unavailable'].join(' · ')]));\n else current.append(e('p',evidence?.state==='limited'?'Choose a period with 250 orders or fewer for current-evidence totals. Verified totals remain available.':'Current evidence unavailable. Reload the period; verified saved-record totals remain available.'));\n data.append(current);\n const details=e('details');details.open=detailExpanded;");
 return s;
});
patch('admin/omniscience/index.html',s=>replace(s,'./entry.mjs?build=convergence92-report','./entry.mjs?build=watchtower-a'));
patch('admin/ironclad/app.mjs',s=>{
 s="import {acquisitionCoverage,gapCount} from './acquisition-coverage.mjs?build=watchtower-a';\n"+s;
 s=replace(s,"['Reconcile',rows.filter(r=>r.reconciliation).length]","['Reconcile',rows.filter(r=>r.reconciliation).length],['Acquisition gaps',gapCount(rows)]");
 s=replace(s,"'Known value','Weighted average landed cost','Inspect'","'Known value','Acquisition coverage','Weighted average landed cost','Inspect'");
 s=replace(s,"rates[r.component_id]?.unitMicro==null?'Unknown':'£'+","acquisitionCoverage(r).label,\n rates[r.component_id]?.unitMicro==null?'Not available':'£'+");
 s=replace(s,"button('Count and stock rules',()=>inventoryDetail(box,r))","button('Count and stock rules',()=>inventoryDetail(box,r)),...(!['complete','empty'].includes(acquisitionCoverage(r).state)?[button('Review acquisition evidence',()=>r.revision==null?inventoryDetail(box,r):go('batches',{componentId:r.component_id}))]:[])");
 s=replace(s,"s.dataset.inventoryDetail='true';","s.dataset.inventoryDetail='true';\n if(r.revision==null&&Number(r.physical)>0)s.append(el('p','Existing stock is not enrolled in acquisition tracking. After checking physical stock, save your actual stock rules to enrol it, then open Batches to record opening-stock evidence. Do not enter a new purchase or receipt for stock already owned.'));\n else if(!['complete','empty'].includes(acquisitionCoverage(r).state))s.append(el('p',acquisitionCoverage(r).label+'. Review existing batches before recording any costs.'));\n");
 return s;
});
patch('admin/ironclad/entry.mjs',s=>replace(s,'./app.mjs?build=artificer120','./app.mjs?build=watchtower-a'));
patch('admin/ironclad/index.html',s=>{const m=s.match(/data-admin-entry="([^"]*entry\.mjs[^"]*)"/);assert(m,'IRONCLAD entry missing');return replace(s,m[0],'data-admin-entry="./entry.mjs?build=watchtower-a"');});
