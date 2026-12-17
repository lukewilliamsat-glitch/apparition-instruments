import {build} from '../spectre/node_modules/esbuild/lib/main.js';
import {readFileSync as read,writeFileSync as write,mkdirSync,copyFileSync as copy,readdirSync} from 'node:fs';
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
assert.equal(sha(prior),'a5fe07d7d62108065608d18d440fdf32a9fb156a7ff7934566f5e6e05aab6eaa','Recheck the live Workshop before applying Authenticity');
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
// Keep all delivered markup. Only revalidate the workshop script and the
// three replacement posters. Existing hero and diagram remain byte-identical.
const html=prior.replace(/(\/visual\/immersion\/(?:bench\.webp|kit\.webp|bleed\.webp|workshop\.mjs))"/g,'$1?v=sv3"');
assert.equal(html.split('?v=sv3').length,5);
assert.deepEqual(links(html),links(prior));
write('static/'+page,html);
for(const file of ['bench.webp','bleed.webp','kit.webp']) copy(dir+file,out+file);
const options={absWorkingDir:dir,bundle:true,minify:true,format:'esm',target:'es2020',legalComments:'inline',nodePaths:[dir+'../spectre/node_modules']};
const license=read('static/assets/phantasm-home109/MESHOPT-LICENSE.txt','utf8');
await build({...options,entryPoints:['gallery.mjs'],loader:{'.woff2':'dataurl'},outExtension:{'.js':'.mjs'},
 splitting:true,banner:{js:'/*! '+license+' */'},outdir:dir+'../../'+out});
await build({...options,entryPoints:['workshop.mjs'],external:['./gallery.mjs?v=sv3'],define:{__TRACES__:JSON.stringify(readings)},outfile:dir+'../../'+out+'workshop.mjs'});
const paths=[page,...readdirSync(out).filter(f=>!['diagram.svg','workshop.css'].includes(f)).sort().map(f=>path+f)];
assert.equal(paths.length,8);
const digests=Object.fromEntries(paths.map(p=>[p,sha(read('static/'+p))]));
if(process.argv.includes('--record'))write(dir+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(read(dir+'paths.json','utf8')));
console.log('Verified',readings.length,'Signal Lab positions and all',links(prior).length,'original links');
