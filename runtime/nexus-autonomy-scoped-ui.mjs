import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),dir=resolve(root,'admin/marketplace'),path=resolve(dir,'workspace.mjs');
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor: '+a);return s.replace(a,()=>b)};
let s=readFileSync(path,'utf8');
s=once(s,"v=>saveSetting(row,{enabled:v}),disabled||!row.canEnable&&!row.enabled","v=>{if(v&&row.canAuthorize&&!row.canEnable){if(!window.confirm('Enable '+row.operation+' automatically? This grants only the tested local operation; eBay listing and dispatch write permissions are unchanged.')){render();return;}void saveSetting(row,{enabled:true,authorize:true});return;}void saveSetting(row,{enabled:v});},disabled||!row.canEnable&&!row.canAuthorize&&!row.enabled");
s=once(s,"row.canAuthorize?'Ready for one-time local activation':'Awaiting provider capability'","row.canAuthorize?'Ready — enable to authorise once':row.authorizationReason||'Awaiting provider capability'");
const start=s.indexOf("if(row.canAuthorize){\n     const activate=el('button','Authorise and enable');"),end=s.indexOf("cards.append(card);",start);
assert.ok(start>=0&&end>start&&s.slice(start,end).includes('card.append(activate);'),'Previous separate action not found');
s=s.slice(0,start)+s.slice(end);
writeFileSync(path,s);
for(const name of readdirSync(dir).filter(x=>/\.(mjs|html)$/.test(x))){
 const p=resolve(dir,name),a=readFileSync(p,'utf8'),next=a.replace(/([\w-]+\.mjs)\?build=[\w-]+/g,'$1?build=nexus-scoped-gates');
 if(next!==a)writeFileSync(p,next);
}
assert.ok(s.includes("!row.canEnable&&!row.canAuthorize&&!row.enabled")&&s.includes("authorize:true")&&s.includes("row.authorizationReason"));
console.log('Existing toggle now performs scoped one-time authorization and displays actual blocked-state reason.');
