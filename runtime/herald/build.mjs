import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root='static/admin/',src='runtime/herald/',read=p=>fs.readFileSync(p,'utf8'),hash=s=>createHash('sha256').update(s).digest('hex');
const manifest={};assert(!fs.existsSync(root+'herald'));fs.mkdirSync(root+'herald');
function put(path,body){fs.writeFileSync(root+path,body);manifest['admin/'+path]=hash(body)}
function edit(s,k,v){assert.equal(s.split(k).length,2,k);return s.replace(k,()=>v)}
let app=read(root+'application.mjs');
app=edit(app," ['omniscience','OMNISCIENCE:", " ['herald','HERALD · Growth','/admin/herald/','Website'],\n ['omniscience','OMNISCIENCE:");
app=edit(app,'export const workspaceDescriptions={',"export const workspaceDescriptions={herald:'Sales, discovery and campaign planning.',");
app=edit(app,"if(p.startsWith('/admin/bundles/'))","if(p.startsWith('/admin/herald/'))return 'herald';if(p.startsWith('/admin/bundles/'))");
put('application.mjs',app);
const paths=['herald.css','entry.mjs','repository.mjs','model.mjs','desk.mjs'];
const rev='herald-'+hash(paths.map(p=>read(src+p)).join('')+app).slice(0,16);
for(const path of paths){
 const text=read(src+path).replace(/from '(\.\/(?:model|repository|desk)\.mjs)'/g,(_,p)=>"from '"+p+"?v="+rev+"'");
 put('herald/'+path,text);
}
put('herald/index.html',`<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>HERALD · Growth | Apparition Instruments</title>
<link rel="stylesheet" href="/admin/herald/herald.css?v=${rev}">
<script type="module" src="/admin/admin-gate.mjs?build=marketplace116a" data-admin-entry="./entry.mjs?v=${rev}"></script>
</head>
<body class="admin-page"><main class="admin-main herald" id="main" data-admin-workspace-owns-title><div id="herald"></div></main></body>
</html>\n`);
if(process.argv.includes('--record'))fs.writeFileSync(src+'paths.json',JSON.stringify(manifest,null,2)+'\n');
else assert.deepEqual(manifest,JSON.parse(read(src+'paths.json')));
console.log('HERALD',rev);
