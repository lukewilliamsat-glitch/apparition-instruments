import {build} from '../spectre/node_modules/esbuild/lib/main.js';
import {readFileSync as read,writeFileSync as write,mkdirSync,copyFileSync as copy} from 'node:fs';
import {basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {forgeCircuit} from '../../static/circuit-forge/model.mjs';
import {forgeResponse} from '../../static/circuit-forge/response.mjs';
import {composeResponse,captureResponse,fractionFromFrequency,inspectResponse} from '../../static/electronics/response/analysis.mjs';
import {captureCircuitState,circuitStateURL,wiringHandoff,designerHandoff} from '../../static/electronics/state/circuit-state.mjs';
import {drawCircuit} from '../../static/wiring-generator/render.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const path='visual/immersion/',out='static/'+path,page='interactive-tools/index.html';
const sha=b=>createHash('sha256').update(b).digest('hex');
const prior=read('static/'+page,'utf8');
assert.equal(sha(prior),'fe26539d8b1e5286df7025382a2853c04b1c4b6cc93cc4cf30c2e0b2288ae4be','Recheck the live Workshop before applying SPECTRE VI');
const links=h=>[...h.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m=>m[1]);
const href=links(prior.split('<main')[1].split('</main>')[0]);
const raw=i=>href[i].replaceAll('&amp;','&');
const demo=volume=>forgeCircuit({position:'neck'},{neck:{volume,tone:10},bridge:{volume:7,tone:10}}).circuit;
const circuit=demo(7);
const link=(c,mode)=>circuitStateURL('/circuit-forge/',captureCircuitState(c),{mode});
assert.equal(link(circuit,'physical'),raw(0));
assert.equal(link(circuit,'signal'),raw(9));
assert.equal(wiringHandoff(circuit),raw(11));
assert.equal(designerHandoff(circuit).url,raw(10));
for(const [from,to] of [['neckPickup.hot','neckVolume.lug3'],['neckVolume.lug2','selector.neck'],['selector.outB','jack.tip']])
 assert(circuit.connections.some(w=>w.from===from&&w.to===to));
assert(circuit.contacts.some(pair=>pair.includes('selector.neck')&&pair.includes('selector.outN')));
mkdirSync(out,{recursive:true});
assert.equal(read(out+'diagram.svg','utf8'),drawCircuit(circuit,{exporting:true,mode:'trace',palette:'editorial'}));

// Bake the exact shared engine's samples into display paths. No approximation
// of the response, alternate electrical model or electrical library in the UI.
const frozen=captureResponse(forgeResponse(demo(10)));
const x=hz=>fractionFromFrequency(hz)*600,y=db=>(10-db)*3;
function curve(points){
 return points.map(({frequency,current},i)=>{
  assert(current>=-70&&current<=10);
  return (i?'L':'M')+x(frequency).toFixed(2)+' '+y(current).toFixed(2)
 }).join('');
}
const readings=[];
for(let i=2;i<=20;i++){
 const c=demo(i/2),trace=composeResponse(forgeResponse(c),{mode:'frozen',frozen});
 assert(trace.supported&&trace.reference&&trace.points.length===201);
 const value=inspectResponse(trace,3000);
 assert(!value.clipped);
 readings.push({volume:i/2,path:curve(trace.points),db:value.current.toFixed(1),px:x(3000),py:y(value.current),url:link(c,'signal')});
}
const current=readings.find(a=>a.volume===7);
assert.equal(current.url,raw(9));
// This assembly was extracted from a byte-identical rebuild of the home page.
// Stop if either end changes, so the two views cannot silently drift apart.
for(const [file,digest] of [
 ['static/assets/bleed115d/scene.bundle.mjs','2ecc77938ab910cd5a15c20038ee119071f0e7825fe48752159b5011882e753c'],
 [dir+'home/assembly.mjs','6a00204d8f623c3f325fab6af345f3d5a9b5c2d264c73662ebfedd08a393a683'],
 [dir+'home/casing-ground.mjs','6cd8954f80e81f88d6fc204f1f38856598509ba60ca2ae6c4b01b2db95a3911e']
])assert.equal(sha(read(file)),digest,'Reconcile landing page geometry: '+file);
const html=prior.replaceAll('?v=sv5','?v=sv6');
assert.equal(html.split('?v=sv6').length,5);
assert.deepEqual(links(html),links(prior));
write('static/'+page,html);
const assets=['bench.webp','bleed.webp','kit.webp','sv-012.glb','sv-013.glb'];
for(const file of assets)copy(dir+file,out+file);
const options={absWorkingDir:dir,bundle:true,minify:true,format:'esm',target:'es2020',legalComments:'inline',nodePaths:[dir+'../spectre/node_modules']};
const license=read('static/assets/phantasm-home109/MESHOPT-LICENSE.txt','utf8');
const modules=await build({...options,metafile:true,entryPoints:['gallery.mjs'],loader:{'.woff2':'dataurl'},outExtension:{'.js':'.mjs'},
 splitting:true,banner:{js:'/*! '+license+' */'},outdir:dir+'../../'+out});
await build({...options,entryPoints:['workshop.mjs'],external:['./gallery.mjs?v=sv6'],define:{__TRACES__:JSON.stringify(readings)},outfile:dir+'../../'+out+'workshop.mjs'});
// Preserve previously fingerprinted chunks for open tabs. Only include
// modules emitted by this build in the new review manifest.
const files=[...assets,'workshop.mjs',...Object.keys(modules.metafile.outputs).map(f=>basename(f))];
const paths=[page,...files.sort().map(f=>path+f)];
assert.equal(paths.length,12);
// Install only the reviewed public derivatives. Existing private thumbnails take priority.
const vaultDir='assets/specimens/';
mkdirSync('static/'+vaultDir,{recursive:true});
for(const id of ['sv-020','sv-021'])for(const ext of ['glb','webp']){
 const name=id+'.'+ext;
 copy(dir+'../vault/'+name,'static/'+vaultDir+name);
 paths.push(vaultDir+name);
}
for(const page of ['admin/specimen-vault/index.html','specimen-vault/index.html']){
 const markup=read('static/'+page,'utf8');
 assert(markup.includes('/specimen-vault/app.mjs?v=115c'));
 write('static/'+page,markup.replace('/specimen-vault/app.mjs?v=115c','/specimen-vault/app.mjs?v=sv6'));
 paths.push(page);
}
const app='specimen-vault/app.mjs',source=read('static/'+app,'utf8');
assert.equal(sha(source),'21c70013b07b05b4966ac675f60b484cabead01823360a44141c8a46209c297d');
write('static/'+app,source.replace('if(thumbnail){',`if(!thumbnail&&!s.active_asset&&['/assets/specimens/sv-020.glb','/assets/specimens/sv-021.glb'].includes(s.public_url)){
    img.src=s.public_url.slice(0,-4)+'.webp';card.prepend(img);
   }
   if(thumbnail){`));
paths.push(app);
const digests=Object.fromEntries(paths.map(p=>[p,sha(read('static/'+p))]));
if(process.argv.includes('--record'))write(dir+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(read(dir+'paths.json','utf8')));
console.log('Verified',readings.length,'Signal Lab positions and all',links(prior).length,'original links');
