// Apply only the reviewed Harness Collection changes to the sealed VII site.
import {build} from '../spectre/node_modules/esbuild/lib/main.js';
import {readFileSync as read,writeFileSync as write,copyFileSync,unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('.',import.meta.url));
const base='visual/mastercraft/',out='static/'+base,kit='wiring-kits/index.html';
const sha=b=>createHash('sha256').update(b).digest('hex');
const html=read('static/'+kit,'utf8');
assert.equal(sha(html),'6f52de4741777e580d5f1a4d82f58b66afd747ac401b72cb5b3290c410d06129');
const retired=['sg.webp','dc.webp','st.webp'];
const landing=html
 .replace('Sunburst single-cut guitar with two humbuckers and four controls','Honey flame maple Les Paul style guitar with cream binding, nickel humbuckers and four amber controls')
 .replace('Rear cavity showing the two volume and two tone controls in the harness','Open mahogany control cavity with the four CTS pots and two Orange Drop capacitors from the assembled harness')
 .replace(/<img src="\/visual\/mastercraft\/(sg|dc|st)\.webp"[^>]*>/g,'')
 .replace(/<span>(?:PRS SE Custom 24|Stratocaster \/ Telecaster) <small>IN DEVELOPMENT<\/small><\/span>/g,
  '<span class="mc-soon"><small>Coming soon</small></span>');
const links=text=>text.match(/<a\b[^>]*>/g);
assert.deepEqual(links(html),links(landing));
assert.equal(landing.match(/<small>Coming soon<\/small>/g)?.length,2);
assert(!/family-row"><img/.test(landing));
for(const path of retired){
 assert(!landing.includes(path));unlinkSync(out+path);
}
const files=['collection.css','collection.mjs','lp.webp','rear.webp','woods.webp','sv-017.glb'];
for(const f of files)copyFileSync(dir+f,out+f);
const license=read('static/assets/phantasm-home109/MESHOPT-LICENSE.txt','utf8');
await build({absWorkingDir:dir,entryPoints:['showroom.mjs'],outfile:dir+'../../'+out+'showroom.mjs',
 nodePaths:[dir+'../spectre/node_modules'],format:'esm',bundle:true,target:'es2020',minify:true,
 loader:{'.woff2':'dataurl'},legalComments:'inline',banner:{js:'/*! '+license+' */'}});
write('static/'+kit,landing);
const fileset=[kit,...[...files,'showroom.mjs'].map(f=>base+f)];
const digests=Object.fromEntries(fileset.map(f=>[f,sha(read('static/'+f))]));
if(process.argv.includes('--record'))write(dir+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(read(dir+'paths.json','utf8')));
console.log('Preserved all',links(html).length,'collection links and the existing catalogue loader.');
