import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir='static/admin/quartermaster/';
function edit(file,...pairs){
 let code=fs.readFileSync(dir+file,'utf8');
 for(const [a,b] of pairs){const out=code.replace(a,b);assert.notEqual(out,code,file+' '+a);code=out}
 fs.writeFileSync(dir+file,code);
}
const refresh=[/(\.\/(?:entry|history-entry|production|hq|manage|workshop)\.mjs\?build=)[\w-]+/g,'$1pool1'];
edit('index.html',refresh);
edit('entry.mjs',refresh);
edit('production.mjs',refresh);
edit('history-entry.mjs',refresh,
 ['current evidenced batch prices','the weighted average cost of available packaging'],
 ['{materials,batches}','{materials}'],
 ['option(item.sku,item.title)',"option(item.sku,item.title+(Number.isSafeInteger(item.available)?' · '+item.available+' available':''))"],
 [/   const batch=el\('select'\);[\s\S]+?   remove.onclick=/,"   const remove=button('Remove material');\n   remove.onclick="],
 [',batch:batch.value||null',''],[',batchField,remove',',remove']);
edit('workshop.mjs',[/          'Select a batch for the matching material',\n/,''],[' Stock adjustments require a batch.',''],
 [/        select\('Packaging batch',.*\n/,''],['([purchase,length','([length'],["kind:'complete',purchase,","kind:'complete',"],['const [,length,width','const [length,width']);
edit('hq.mjs',refresh,["'Latest batch total',r.latest_batch_minor===null?null:gbp(r.latest_batch_minor)","'Stock value',r.pool_minor==null?null:gbp(r.pool_minor)"],
 ["'Latest batch average per unit',r.latest_batch_qty?gbp(r.latest_batch_minor/r.latest_batch_qty):null","'Weighted cost per unit',r.pool_average==null?null:Number(r.pool_average).toFixed(2)+'p'"],
 ['Remaining in batch','Remaining from purchase'],['Actual batch total','Purchase total'],['Inspect batch','Inspect receipt'],['Actual total batch cost','Purchase total']);
edit('manage.mjs',[/Batch /g,'Receipt '],[/ batch /g,' receipt ']);
