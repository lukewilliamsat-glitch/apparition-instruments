import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const source=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8');
const hash=value=>createHash('sha256').update(value).digest('hex');
const read=name=>fs.readFileSync('static/admin/marketplace/'+name,'utf8');
for(const [path,digest] of Object.entries(JSON.parse(source('../sentinel/paths.json'))))assert.equal(hash(fs.readFileSync('static/'+path)),digest);
let app=read('workspace.mjs');
function edit(before,after){
 assert.equal(app.split(before).length,2,before);app=app.replace(before,()=>after);
}
edit(' function dashboard(){',source('panel.js')+'\n function dashboard(){');
edit('let overviewAt=null,settingsAt=null;',"let overviewAt=null,settingsAt=null,caseFilter='all',caseQuery='';");
edit('board.append(cards,health,issues','board.append(cards,health,evidencePanel(),issues');
edit("case 'Requires attention':attention();","case 'Requires attention':cases();");
edit("if(type==='mapping'&&!allocation){",`if(type==='fulfilment'){
    actions.append(button(issue.ref?'Compare eBay order':'Check recent orders',()=>focusOrder(issue.ref),busy||env!=='production'||!overview?.connected));
   }else if(type==='mapping'&&!allocation){`);
edit("   actions.append(button('Dismiss with reason'","   if(type!=='fulfilment')actions.append(button('Dismiss with reason'");
edit("type==='financial'?'Financial review'","type==='fulfilment'?'Check before packing':type==='financial'?'Financial review'");
edit("['all','All returned']","['all','All returned'],['concerns','Fulfilment and stock review']");
edit("rows.filter(row=>(filter==='all'||","rows.filter(row=>(filter==='all'||filter==='concerns'&&orderConcern(row)||");
edit("row.local?'Already recorded':importIssues(row).join(' · ')||(row.commercial.mode==='historical'?'Eligible for historical import':'Eligible for active fulfilment')","reviewOrder(row)");
edit("row.lines.map(x=>x.qty+' × '+x.mapping.sku).join(', ')","row.lines.map(mappedUnits).join(', ')");
edit("button('Confirm import',()=>{pane.close();",`button('Confirm import',()=>{
   if(historic.some(row=>!['deduct','accounted'].includes(decisions.get(row.ref)??batchStock))){
    pane.querySelector('[role="alert"]').textContent='Choose a stock treatment for every historical sale before importing.';return;
   }
   pane.close();`);
edit("   env=v;window.sessionStorage",`   if(busy){render();return;}
   caseFilter='all';caseQuery='';search='';filter='all';importBatch=[];importReceipts=[];
   Object.assign(localFilter,{q:'',from:'',through:'',status:'all'});appliedSyncFilters={...localFilter};
   env=v;window.sessionStorage`);
edit('  const result=await call(\'orders\',',`  rows=[];ordersLoaded=false;selected.clear();
  const result=await call('orders',`);
edit('  rows=result.rows;ordersLoaded=true;for(const ref of [...selected])if(!rows.some(row=>row.ref===ref&&eligible(row)))selected.delete(ref);',`  if(!Array.isArray(result.rows)||result.rows.some(r=>!r?.ref||!Array.isArray(r.lines))||
    new Set(result.rows.map(r=>r.ref.toLowerCase())).size!==result.rows.length)
   throw Error('Incomplete or duplicate order results. Retrieve the orders again.');
  rows=result.rows;ordersLoaded=true;`);
edit("const eligible=row=>env==='production'&&overview?.manualImportReady&&importIssues(row).length===0&&!row.local;",
 `const eligible=row=>env==='production'&&overview?.connected&&overview?.manualImportReady&&
  ['new','historical'].includes(row.commercial?.mode)&&importIssues(row).length===0&&!row.local&&
  !(row.commercial.mode==='new'&&row.fulfilment!=='NOT_STARTED')&&
  ![...importBatch,...importReceipts].some(x=>x.ref===row.ref&&x.state==='pending');`);
edit("  const apply=()=>work(async()=>{selectedLocal.clear();await loadLocals(0);});","  const apply=()=>work(async()=>{selectedLocal.clear();local=[];localTotal=0;localNext=null;await loadLocals(0);});");
edit("   selectedLocal.clear();localOffset=0;","   selectedLocal.clear();local=[];localTotal=0;localNext=null;localOffset=0;");
edit("caseFilter='fulfilment';return go", "caseFilter='fulfilment';caseQuery='';return go");
edit("  syncRun=null;await loadLocals(localOffset);await refresh();", "  syncRun=null;selectedLocal.clear();rows=[];ordersLoaded=false;selected.clear();await loadLocals(localOffset);await refresh();");
edit("  if(!syncRun)syncRun=(await call",`  if(ids&&(!Array.isArray(ids)||!ids.length||syncRun))throw Error('Check the order selection and current run first.');
  if(!syncRun)syncRun=(await call`);
app=source('pulse.mjs').replaceAll('export function ','function ')+'\n'+app;
const css=read('market.css')+'\n'+source('panel.css');
const v='relay-'+hash(app+css).slice(0,16);
const html=read('index.html').replaceAll('sentinel-5dda4783a7e5f4c2',v);
assert.equal(html.split(v).length,3);
const files={};
for(const [name,data] of Object.entries({'workspace.mjs':app,'market.css':css,'index.html':html})){
 files['admin/marketplace/'+name]=hash(data);
 fs.writeFileSync('static/admin/marketplace/'+name,data);
}
if(process.argv.includes('--record'))fs.writeFileSync(new URL('paths.json',import.meta.url),JSON.stringify(files,null,2)+'\n');
else assert.deepEqual(files,JSON.parse(source('paths.json')));
console.log('SENTINEL II',v);
