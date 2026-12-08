import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const site=resolve(process.argv[2]);
const from=await readFile(resolve(site,'admin/application.mjs'),'utf8');
const old="['ironclad','IRONCLAD: Stock & purchasing','/admin/ironclad/','Stock & purchasing'],";
if(from.split(old).length!==2)throw Error('Admin navigation changed in the sealed baseline.');
await writeFile(resolve(site,'admin/application.mjs'),from.replace(old,old+"['artificer','ARTIFICER: Measurement & QC','/admin/artificer/','Stock & purchasing'],"));
const path=resolve(site,'admin/artificer');
await mkdir(path,{recursive:true});
await cp(fileURLToPath(new URL('./ui/',import.meta.url)),path,{recursive:true});
const armoury=resolve(site,'admin/ironclad/app.mjs');
const original=await readFile(armoury,'utf8');
const first=original.indexOf(' async measurements(signal,p){');
const last=original.indexOf(' async stocktakes(',first);
if(first<0||last<0)throw Error('IRONCLAD bench seam changed.');
const handoff=(title,tab)=>` async ${title}(signal,p){
  const box=section('${title==='sets'?'Precision matching':'Measurement bench'}','Use ARTIFICER for typed readings and physical sets.');
  const link=el('a','Open ARTIFICER');const url=new URL('/admin/artificer/',location.origin);
  if(p.componentId)url.searchParams.set('component',p.componentId);
  if(p.batchId)url.searchParams.set('batch',p.batchId);
  url.hash='${tab}';link.href=url.href;box.append(link);return [box];
 },\n`;
await writeFile(armoury,original.slice(0,first)+handoff('measurements','measurement-bench')+handoff('sets','precision-matching')+original.slice(last));
for(const [file,before,after] of [
 ['index.html','./entry.mjs?build=marketplace116a','./entry.mjs?build=artificer120'],
 ['entry.mjs',"./app.mjs?build=116a",'./app.mjs?build=artificer120']
]){
 const path=resolve(site,'admin/ironclad',file);
 const current=await readFile(path,'utf8');
 const target=file==='entry.mjs'?current.match(/\.\/app\.mjs\?build=[^'"]+/)?.[0]:before;
 if(!target||!current.includes(target))throw Error('IRONCLAD asset reference changed in '+file);
 await writeFile(path,current.replace(target,after));
}
