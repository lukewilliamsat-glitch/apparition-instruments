import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),dir=resolve(root,'admin/marketplace');
const files=readdirSync(dir).filter(p=>p.endsWith('.mjs'));
const anchor="const state=el('p',row.canEnable?row.enabled?'Scheduled':'Disabled':'Awaiting provider capability');";
const candidates=files.filter(p=>readFileSync(resolve(dir,p),'utf8').includes(anchor));
assert.equal(candidates.length,1);
const path=resolve(dir,candidates[0]),once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor '+a);return s.replace(a,()=>b)};
let s=readFileSync(path,'utf8');
s=once(s,anchor,"const state=el('p',row.canEnable?row.enabled?'Scheduled':'Disabled':row.canAuthorize?'Ready for one-time local activation':'Awaiting provider capability');");
const at=s.indexOf("for(const row of settingsState.automation){"),stop=s.indexOf("content.append(cards);",at);
assert.ok(at>=0&&stop>at,'Exact settings scope unavailable');
let section=s.slice(at,stop);
section=once(section,"cards.append(card);","if(row.canAuthorize){\n     const activate=el('button','Authorise and enable');activate.type='button';activate.disabled=disabled;\n     activate.addEventListener('click',()=>{if(!window.confirm('Enable '+row.operation+' automatically? This grants the tested local operation only; existing eBay listing and dispatch permissions are unchanged.'))return;void saveSetting(row,{enabled:true,authorize:true});});\n     card.append(activate);\n    }\n    cards.append(card);");
s=s.slice(0,at)+section+s.slice(stop);
writeFileSync(path,s);
for(const name of readdirSync(dir).filter(x=>/\.(mjs|html)$/.test(x))){
 const p=resolve(dir,name),a=readFileSync(p,'utf8'),next=a.replace(/([\w-]+\.mjs)\?build=[\w-]+/g,'$1?build=nexus-activation');
 if(next!==a)writeFileSync(p,next);
}
assert.ok(s.includes("row.canAuthorize")&&s.includes("authorize:true")&&s.includes("window.confirm"));
console.log('One-time scoped activation button added to existing settings only; no stylesheet or other workspace changes: '+candidates[0]);
