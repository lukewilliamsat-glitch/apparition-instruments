// Simulate URL reuse without evaluating any release script. A passing link
// checks static exports only. Actual cache policy and runtime behaviour differ.
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
const work=resolve(process.argv[2]),origin='https://fixture.invalid';
const [prior,current]=JSON.parse(readFileSync(0,'utf8'));
const sources=new Map();
function read(tree,path){
 const root=resolve(work,tree),file=resolve(root,'.'+decodeURIComponent(path));
 assert.ok(file.startsWith(root+sep));
 if(!sources.has(file))sources.set(file,readFileSync(file,'utf8'));
 return sources.get(file);
}
function local(spec,ref,scope){
 let u=new URL(spec,ref);assert.equal(u.origin,origin);
 for(const [key,aliases] of Object.entries(scope)){
  const alternative=aliases[u.pathname+u.search];
  if(ref.startsWith(origin+key)&&alternative)u=new URL(alternative,origin);
 }
 assert.equal(u.origin,origin);assert.ok(u.pathname.endsWith('.mjs'),u.pathname);
 return u.href;
}
async function probe(docs,choose){
 const groups=new Map(),visited=new Set(),stale=new Set();
 let linked=0,routes=0;
 for(const doc of docs){
  const key=JSON.stringify(doc.scope);
  if(!groups.has(key))groups.set(key,{scope:doc.scope,roots:new Set()});
  const roots=groups.get(key).roots;
  for(const spec of doc.roots){
   const id=local(spec,origin+doc.page,doc.scope);roots.add(id);
   const {pathname}=new URL(id);
   if(!['/storefront/collection-67.mjs','/storefront/entry.mjs'].includes(pathname))continue;
   const source=read(choose(id),pathname);
   const selections=[...source.matchAll(/\[\s*'[^']+',\s*'([^']+)',\s*\(\)\s*=>\s*import\('([^']+)'\)/g)].filter(m=>doc.ids.includes(m[1]));
   assert.equal(selections.length,1,doc.page);
   routes++;roots.add(local(selections[0][2],id,doc.scope));
  }
 }
 assert.equal(routes,20);
 for(const {scope,roots} of groups.values()){
  const modules=new Map();
  function get(id){
   if(!modules.has(id)){
    const path=new URL(id).pathname,tree=choose(id),s=read(tree,path);
    if(tree==='base'&&read('site',path)!==s)stale.add(id);
    modules.set(id,new vm.SourceTextModule(s,{identifier:id}));visited.add(id);
    if(!['/storefront/collection-67.mjs','/storefront/entry.mjs'].includes(path)){
     for(const m of s.matchAll(/\bimport\(\s*['"]([^'"\s]+)['"]\s*\)/g))roots.add(local(m[1],id,scope));
    }
   }
   return modules.get(id);
  }
  for(const id of roots){
   const m=get(id);
   if(m.status==='unlinked')await m.link((spec,ref)=>get(local(spec,ref.identifier,scope)));
  }
  for(const mod of modules.values())assert.equal(mod.status,'linked');
  linked+=modules.size;
 }
 return {visited,linked,stale};
}
const old=await probe(prior,()=> 'base'),fresh=await probe(current,()=> 'site');
const eligible=[...old.stale].filter(id=>fresh.visited.has(id));
const paths=new Set(eligible.map(id=>new URL(id).pathname));
const changed=Array.from(fresh.visited).filter(id=>{
 const p=new URL(id).pathname;return read('site',p)!==read('base',p);
});
assert.equal(new Set(changed.map(u=>new URL(u).pathname)).size,26);
console.log('Release and candidate scoped links',old.linked,fresh.linked);
console.log('Changed module URLs carried forward',eligible.length,'paths',paths.size,'new URLs',changed.length-eligible.length);
console.log('Shared paths',...Array.from(paths).sort());
let cycles=0,total=0;
for(const [label,docs] of [['old',prior],['new',current]]){
 // A cache may hold an old asset only at an exact URL present on release 70.
 for(const stale of ['none','all',...paths]){
  const select=id=>old.visited.has(id)&&(stale==='all'||new URL(id).pathname===stale)?'base':'site';
  const run=await probe(docs,select);
  if(stale==='none')assert.equal(run.stale.size,0);
  else if(stale!=='all')assert.ok(run.stale.size>0,stale);
  cycles++;total+=run.linked;
  console.log(label,stale,'links',run.linked,'changed old responses',run.stale.size);
 }
}
console.log('Passed',cycles,'cache scenarios,',total,'scoped links, no module execution.');
