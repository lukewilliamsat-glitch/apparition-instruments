import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative,dirname,extname} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(process.argv[2]),out=process.argv[3],inventory=JSON.parse(readFileSync(process.argv[4],'utf8'));
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(resolve(dir,x.name)):x.isFile()?[resolve(dir,x.name)]:[]);}
const files=walk(root),rel=p=>relative(root,p).replaceAll('\\','/'),known=new Set(files.map(rel));
const functionNames=[...new Set(inventory.functions.filter(x=>x.schema==='public').map(x=>x.name))];
const relations=inventory.relations.filter(x=>x.schema==='public').map(x=>x.name);
function references(source,names){return names.filter(n=>["'",'"',String.fromCharCode(96)].some(q=>source.includes(q+n+q))||source.includes('rpc/'+n)||source.includes('rest/v1/'+n));}
function target(path,spec){const value=spec.split(/[?#]/)[0];if(!value||(!value.startsWith('.')&&!value.startsWith('/')))return null;return rel(value.startsWith('/')?resolve(root,'.'+value):resolve(dirname(path),value));}
const modules=[],entries=[];
for(const p of files){
 const name=rel(p),ext=extname(p);
 if(!['.js','.mjs','.html'].includes(ext))continue;
 const s=readFileSync(p,'utf8'),imports=[];
 const refs=ext==='.html'?[...s.matchAll(/(?:data-admin-entry|src|href)\s*=\s*["']([^"']+\.(?:mjs|js)(?:[?#][^"']*)?)["']/g)].map(m=>m[1]):[...s.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g)].map(m=>m[1]);
 for(const spec of refs){const resolved=target(p,spec);imports.push({spec,resolved,exists:resolved===null?null:known.has(resolved)});}
 const row={path:name,sha256:createHash('sha256').update(s).digest('hex'),imports,public_rpc_literals:references(s,functionNames),public_relation_literals:references(s,relations),dynamic_import:/\bimport\s*\(\s*(?!["'])/.test(s),dynamic_request:/\b(?:fetch|send|rpc)\s*\(\s*(?!["'])/.test(s)};
 if(ext==='.html')entries.push(row);else modules.push(row);
}
const byPath=new Map([...entries,...modules].map(x=>[x.path,x]));
function reach(entry){const visited=new Set(),queue=[entry.path];while(queue.length){const p=queue.pop();if(visited.has(p))continue;visited.add(p);for(const i of byPath.get(p)?.imports??[])if(i.resolved&&byPath.has(i.resolved))queue.push(i.resolved);}return [...visited].sort();}
const routes=entries.map(e=>{const reachable=reach(e);return {path:e.path,modules:reachable.filter(p=>p!==e.path),rpc_literals:[...new Set(reachable.flatMap(p=>byPath.get(p)?.public_rpc_literals??[]))].sort()};});
const missing=[...entries,...modules].flatMap(e=>e.imports.filter(i=>i.exists===false).map(i=>({from:e.path,...i})));
const summary={files:files.length,html:entries.length,script_modules:modules.length,local_import_edges:[...entries,...modules].reduce((n,m)=>n+m.imports.filter(i=>i.resolved!==null).length,0),unresolved_local_references:missing.length,distinct_public_rpc_literals:new Set(modules.flatMap(m=>m.public_rpc_literals)).size,modules_with_dynamic_request:modules.filter(m=>m.dynamic_request).length};
writeFileSync(out,JSON.stringify({summary,scope:'Static lexical scan of exact sealed B1 hotfix Pages artifact. Literal references only: not runtime reachability, permissions or usage evidence. Missing references require review; route reach can overapproximate shared allowlists.',entries,modules,routes,missing},null,2)+'\n');
console.log('NEXUS_SCAN '+JSON.stringify(summary));
for(const r of routes.filter(r=>/^admin\/(?:orders|omniscience|ironclad|quartermaster|marketplace|site-operations)\//.test(r.path)))console.log('NEXUS_ROUTE '+JSON.stringify({path:r.path,modules:r.modules.length,rpc_literals:r.rpc_literals.length}));
console.log('NEXUS_MISSING '+JSON.stringify(missing.slice(0,20)));
