import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const from=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const files={};
const get=path=>fs.readFileSync('static/admin/'+path,'utf8');
function put(path,data){
 const target='admin/'+path;
 files[target]=hash(data);fs.writeFileSync('static/'+target,data);
}
let app=get('ironclad/app.mjs');
function replace(original,replacement){
 assert.equal(app.split(original).length,2,original);
 app=app.replace(original,()=>replacement);
}
const logic=from('logic.mjs').replaceAll('export ','');
replace("inventory:'Inventory Command',","inventory:'Inventory Command',review:'Acquisition review',");
replace("params.get('view')==='purchases'?", "params.get('view')==='review'?'review':params.get('view')==='purchases'?");
replace(' const renderers={',from('review.js')+'\n const renderers={\n review:acquisitionReview,');
replace("  const unenrolled=unenrolledIds(rows);",`  box.append(actions(button('Review costs across all pages',()=>go('review'))));
  const unenrolled=unenrolledIds(rows);`);
replace(" async function purchaseDetail(box,r){"," async function purchaseDetail(box,r,focus=null){");
replace("   const items=record.lines;",`   const items=record.lines;
   if(focus&&(record.header.id!==r.id||record.header.revision!==r.revision||
    !['ordered','partial'].includes(record.header.state)||!items.some(x=>x.id===focus.line.id&&
     x.component_id===focus.line.component_id&&x.received===focus.line.received&&x.quantity===focus.line.quantity)))
    throw Error('Purchase changed. Refresh the acquisition review.');`);
replace("     else{\n      const disposition=","     else if(!focus){\n      const disposition=");
replace("lineFields=items.filter(l=>Number(l.quantity)>Number(l.received))","lineFields=items.filter(l=>(!focus||l.id===focus.line.id)&&Number(l.quantity)>Number(l.received))");
replace("})),receive.querySelector('.actions'));s.append(receive);",` })),receive.querySelector('.actions'));
    if(!focus)s.append(receive);`);
replace("    const historical=el('details');",`    const increase=el('p',null,'counted-preview');increase.setAttribute('role','status');
    function showIncrease(){
     const amounts=lineFields.map(x=>Number(x.q.value()));
     const total=amounts.reduce((n,x)=>n+x,0);
     increase.textContent=amounts.every((n,i)=>whole(n)&&n<=lineFields[i].l.quantity-lineFields[i].l.received)?
      'New delivery · physical stock increases by '+total+' units. Already counted? Use the historical option below.':
      'Check quantities against the outstanding balance.';
    }
    receive.insertBefore(increase,receive.lastElementChild);receive.addEventListener('input',showIncrease);
    receive.addEventListener('click',showIncrease);showIncrease();
    const historical=el('details');`);
replace("const [stock,batches]=await Promise.all([read('inventory',{componentId:l.component_id,limit:1}),read('batches',{componentId:l.component_id,limit:100})]);",`const localSignal=request.signal;
      const [stock,batches]=await Promise.all([read('inventory',{componentId:l.component_id,limit:1},localSignal),
       collectPages(p=>read('batches',{componentId:l.component_id,...p},localSignal),'id',localSignal)]);`);
replace("const eligible=batches.filter(b=>['opening','adjustment'].includes(b.origin)&&b.cost_minor==null&&b.quantity===b.remaining&&b.remaining>0&&!b.measured);",`const eligible=batches.filter(b=>unusedSource(b,l.component_id));
      if(focus&&(!row||row.revision!==focus.stock.revision||row.physical!==focus.stock.physical||
       row.known_units!==focus.stock.known_units||!estimateLink(row,batches,l))){
       editor.append(el('p','Stock changed. Refresh the review before continuing.','error'));return;
      }
      if(row&&(row.component_id!==l.component_id||row.reconciliation||row.pool&&
        (classifyStock(row).state!=='gap'||row.available!==row.physical))){
       editor.append(el('p','Check the stock balance and active holds before linking evidence.'));return;
      }`);
replace("      editor.append(el('p','Current physical stock: '+row.physical+' · No additional stock will be received.'),",`      const impact=el('p',null,'counted-preview');impact.setAttribute('role','status');
      const limitFor=b=>Math.min(b?.remaining??0,l.quantity-l.received,whole(row.known_units)?row.physical-row.known_units:row.physical);
      function previewCounted(){
       const b=eligible.find(x=>x.id===source.value()),n=Number(qty.value()),limit=limitFor(b);
       qty.i.max=String(limit);
       const cost=receiptCost(l,n);
       impact.textContent=!b?'Select a stock entry and verify the original invoice.':
        !whole(n)||n<1||n>limit||cost==null?'Choose 1 to '+limit+' units from the selected entry.':
        'Physical stock stays at '+row.physical+' · Cost linked '+money(cost)+' · '+(l.quantity-l.received-n)+' outstanding on this line'+
        (whole(row.known_units)?' · '+(row.physical-row.known_units-n)+' units still without cost':'');
      }
      source.i.addEventListener('change',previewCounted);qty.i.addEventListener('input',previewCounted);previewCounted();
      editor.append(el('p','Current physical stock · '+row.physical+' · No additional stock will be received.'),impact,`);
replace("if(!batch||number>batch.remaining||proof.value().trim().length<5||!date.value())", "if(!batch||number>limitFor(batch)||receiptCost(l,number)==null||proof.value().trim().length<5||!date.value()||!reference.value().trim())");
replace("if(!confirm('Record '+number+' already-counted '+l.name+' units against this purchase?", "if(!confirm('Record '+number+' already-counted '+l.name+' units at '+money(receiptCost(l,number))+' total against this purchase?");
replace("    s.append(historical);","    s.append(historical);\n    if(focus)historical.open=true;");
replace("   box.append(s);s.scrollIntoView({block:'nearest'});",`   box.append(s);
   if(focus){
    const line=s.querySelector('[aria-label="Outstanding component"]');
    if(line){line.value=focus.line.id;line.dispatchEvent(new Event('change'));line.focus();}
   }
   s.scrollIntoView({block:'nearest'});`);
app=logic.split('function dispatchEvidence')[0]+logic.slice(logic.indexOf('function receiptCost'))+'\n'+app;
const css=get('ironclad/armoury.css')+'\n'+from('ledger.css');
const version='ledger-'+hash(app+css).slice(0,16);
const html=get('ironclad/index.html').replace('entry.mjs?build=eternity1','entry.mjs?build='+version).replace('armoury.css"','armoury.css?v='+version+'"');
const entry=get('ironclad/entry.mjs').replace('app.mjs?build=eternity1','app.mjs?build='+version);
assert.equal(html.split(version).length,3);assert(entry.includes(version));
put('ironclad/app.mjs',app);put('ironclad/armoury.css',css);put('ironclad/index.html',html);put('ironclad/entry.mjs',entry);
app=get('marketplace/workspace.mjs');
replace(' function evidencePanel(){',from('dispatch.js')+'\n function evidencePanel(){');
replace("case 'Dispatch':content.append","case 'Dispatch':dispatchPanel();content.append");
replace("  if(next==='Overview'||","  if(next==='Overview'||next==='Dispatch'||");
replace("  board.append(cards,health,evidencePanel()",`  quick.append(link('Review acquisition gaps','/admin/ironclad/?view=review'));
  board.append(cards,health,evidencePanel()`);
app=logic.slice(0,logic.indexOf('const keyOk'))+logic.slice(logic.indexOf('function dispatchEvidence'),logic.indexOf('function receiptCost'))+'\n'+app;
const marketCss=get('marketplace/market.css')+'\n'+from('dispatch.css');
const revision='ledger-'+hash(app+marketCss).slice(0,16);
const page=get('marketplace/index.html').replaceAll('relay-a67605c7995e8c1d',revision);
assert.equal(page.split(revision).length,3);
put('marketplace/workspace.mjs',app);put('marketplace/market.css',marketCss);put('marketplace/index.html',page);
if(process.argv.includes('--record'))fs.writeFileSync(new URL('paths.json',import.meta.url),JSON.stringify(files,null,2)+'\n');
else assert.deepEqual(files,JSON.parse(from('paths.json')));
console.log('SENTINEL III',version,revision);
