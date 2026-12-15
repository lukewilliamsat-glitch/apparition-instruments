import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),read=p=>readFileSync(resolve(root,p),'utf8'),write=(p,s)=>writeFileSync(resolve(root,p),s);
const changes=[];
for(const p of ['admin/orders/profitability.mjs','admin/orders/nexus.mjs','admin/orders/cost-review.mjs']){
 const original=read(p);let s=original;
 if(p.endsWith('profitability.mjs')){
  const line="    ['Material-only subtotal',amount(c?.materialOnlyMinor),'Excluded from landed acquisition and partial contribution'],";
  const rows=s.split('\n');assert.equal(rows.filter(v=>v.trim()===line.trim()).length,1);s=rows.filter(v=>v.trim()!==line.trim()).join('\n');
  s=s.replace(/,row\.materialOnly!==null\?'Material only '\+amount\(row\.materialOnly\):''/g,'');
 }
 if(p.endsWith('nexus.mjs'))s=s.replace(/^\s*if\(Number\.isSafeInteger\(c\?\.materialOnlyMinor\)\)lines\.push\('Material-only subtotal: £'\+\(c\.materialOnlyMinor\/100\)\.toFixed\(2\)\);\r?\n/m,'');
 if(p.endsWith('cost-review.mjs'))s=s.replace(/,materialOnly:Number\.isSafeInteger\(trace\.materialOnlyMinor\)\?trace\.materialOnlyMinor:null/g,'');
 if(s!==original){write(p,s);changes.push(p);}
}
assert.ok(changes.includes('admin/orders/profitability.mjs'));
for(const p of ['admin/orders/profitability.mjs','admin/orders/nexus.mjs','admin/orders/cost-review.mjs'])assert.ok(!/Material-only subtotal|Material only '\+amount/.test(read(p)),p+' obsolete display');
function walk(d){for(const e of readdirSync(resolve(root,d),{withFileTypes:true})){const p=d+'/'+e.name;if(e.isDirectory())walk(p);else if(/\.(html|mjs)$/.test(p)){const a=read(p),s=a.replace(/((?:app|financial-order|profitability|nexus|cost-review|workspace)\.mjs)\?build=(?:nexus-wave[5-8]|nexus-costs-v3)(?![\w-])/g,'$1?build=nexus-finality');if(s!==a){write(p,s);changes.push(p)}}}}
walk('admin/orders');walk('admin/marketplace');
console.log('Obsolete acquisition diagnostic removed; no stylesheet or accounting change. Changed modules: '+[...new Set(changes)].join(', '));
