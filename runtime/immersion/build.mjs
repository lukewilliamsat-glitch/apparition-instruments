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
assert.equal(sha(prior),'8f1e236cc05d884ce6cd1440bdb33d8660ef00cb9a11e30113aafa210c938dee','Recheck the live Workshop before applying Immersion');
const links=h=>[...h.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m=>m[1]);
const href=links(prior.split('<main')[1].split('</main>')[0]);
const raw=i=>href[i].replaceAll('&amp;','&');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const demo=volume=>forgeCircuit({position:'neck'},{neck:{volume,tone:10},bridge:{volume:7,tone:10}}).circuit;
const circuit=demo(7);
const link=(c,mode)=>circuitStateURL('/circuit-forge/',captureCircuitState(c),{mode});
assert.equal(link(circuit,'physical'),raw(0));
assert.equal(link(circuit,'signal'),raw(9));
assert.equal(wiringHandoff(circuit),raw(8));
assert.equal(designerHandoff(circuit).url,raw(10));
for(const [from,to] of [['neckPickup.hot','neckVolume.lug3'],['neckVolume.lug2','selector.neck'],['selector.outB','jack.tip']])
 assert(circuit.connections.some(w=>w.from===from&&w.to===to));
assert(circuit.contacts.some(pair=>pair.includes('selector.neck')&&pair.includes('selector.outN')));
mkdirSync(out,{recursive:true});
write(out+'diagram.svg',drawCircuit(circuit,{exporting:true,mode:'trace',palette:'editorial'}));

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
const reference=curve(frozen.points),current=readings.find(a=>a.volume===7);
assert.equal(current.url,raw(9));
const figure=read(dir+'workshop.html','utf8');
const marks=[20,100,500,1000,3000,10000,20000].map(n=>'<span style="left:'+x(n)/6+'%" class="im-hz">'+(n>=1000?n/1000+'k':n)+'</span>').join('');
const vertical=[0,-20,-40,-60].map(n=>'<span style="top:'+y(n)/2.4+'%" class="im-db">'+String(n).replace('-','−')+'</span>').join('');
const grids=[...Array.from({length:7},(_,i)=>'M0 '+(i+1)*30+'H600'),...[30,40,50,60,70,80,90,100,200,300,400,500,600,700,800,900,1000,2000,3000,4000,5000,6000,7000,8000,9000,10000].map(n=>'M'+x(n).toFixed(2)+' 0V240')].join('');
const pause=prior.match(/<button type="button" class="sp-pause".*?<\/button>/)[0].replaceAll('Pause animation','Pause workshop motion');
// Decorative interlude. Kept separate from the calibrated chart.
const ribbon=Array.from({length:19},(_,i)=>{
 const a=i-9;
 return '<path d="M0 76 C290 '+(55+2*a)+' 315 '+(157+3*a)+' 569 70 S839 '+(66-6*a)+' 961 75 S1190 '+(33+3*a)+' 1440 73" pathLength="100"/>';
}).join('');
const tokens={pause,ribbon,marks,vertical,grids,reference,line:current.path,decibels:current.db.replace('-','−'),xp:current.px,yp:current.py,
 assumptions:escape(forgeResponse(circuit).assumptions.join(' '))};
const body=figure.replace(/\[\[(\w+)\]\]/g,(_,key)=>{
 const value=/^\d+$/.test(key)?href[Number(key)]:tokens[key];assert.notEqual(value,undefined,key);return value;
});
const html=prior.slice(0,prior.indexOf('<div class="vc-index">'))
 .replace('<script type="module" src="/visual/spectre/boot.mjs"></script>', '<link rel="stylesheet" href="/visual/immersion/workshop.css"><script type="module" src="/visual/immersion/workshop.mjs"></script>')
 .replace('it-motion spectre"','it-motion spectre" data-scene="0"')
 .replace(/<button type="button" class="sp-pause".*?<\/button>/,pause)
 +body+prior.slice(prior.indexOf('</main>'));
for(const a of links(prior))assert(links(html).filter(v=>v===a).length>=links(prior).filter(v=>v===a).length);
assert.deepEqual([...new Set(links(html))].sort(),[...new Set(links(prior))].sort());
assert(!html.includes('[['));
write('static/'+page,html);
for(const file of ['workshop.css','bench.webp','bleed.webp','kit.webp']) copy(dir+file,out+file);
const options={absWorkingDir:dir,bundle:true,minify:true,format:'esm',target:'es2020',legalComments:'inline',nodePaths:[dir+'../spectre/node_modules']};
await build({...options,entryPoints:['gallery.mjs'],loader:{'.woff2':'dataurl'},outfile:dir+'../../'+out+'gallery.mjs'});
await build({...options,entryPoints:['workshop.mjs'],external:['./gallery.mjs'],define:{__TRACES__:JSON.stringify(readings)},outfile:dir+'../../'+out+'workshop.mjs'});
const paths=[page,...readdirSync(out).sort().map(f=>path+f)];
const digests=Object.fromEntries(paths.map(p=>[p,sha(read('static/'+p))]));
if(process.argv.includes('--record'))write(dir+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(read(dir+'paths.json','utf8')));
console.log('Verified',readings.length,'Signal Lab positions and all',links(prior).length,'original links');
