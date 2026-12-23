// Resolve the site's own renderer against its in-memory Node adapters. Its
// browser imports would otherwise load the commerce catalogue on every visit.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
let requests = 0;
globalThis.fetch = () => { requests++; throw Error('No networking in the circuit build'); };
const {default:preset} = await import('../../static/monolith/les-paul.mjs');
const {makeCircuit} = await import('../../static/wiring-generator/model.mjs');
const {applyCircuitAnalysis,captureCircuitState,readCircuitState} = await import('../../static/electronics/state/circuit-state.mjs');
const {demoBleeds} = await import('../../static/electronics/presentation/homepage-state.mjs');
const {drawCircuit} = await import('../../static/wiring-generator/render.mjs');
const {forgeResponse} = await import('../../static/circuit-forge/response.mjs');
const {responseFor,labPath} = await import('../../static/monolith/forge.mjs');

const scenes = {};
let checked = 0;
for (const [id,{network,label}] of Object.entries(demoBleeds)) {
  const state = structuredClone(preset.configuration);
  state.configuration.bleed = network;
  state.controlPositions.neck = {volume:7,tone:10};
  const circuit = applyCircuitAnalysis(makeCircuit(state.configuration),state);
  const route = {
    neckHot:['neckPickup.hot','neckVolume.lug3'],
    neckOutput:['neckVolume.lug2','selector.neck'],
    toggleJoin:['selector.outN','selector.outB'],
    jackSignal:['selector.outB','jack.tip']
  };
  // Both modern tone branches must agree with the PHANTASM cutaway.
  for (const side of ['neck','bridge']) {
    route[side+'ToneFeed'] = [side+'Volume.lug3',side+'Cap.a'];
    route[side+'ToneCap'] = [side+'Cap.b',side+'Tone.lug2'];
    route[side+'ToneGround'] = [side+'Tone.lug1',side+'Tone.case'];
    route[side+'Cases'] = [side+'Volume.case',side+'Tone.case'];
  }
  for (const [key,terminals] of Object.entries(route)) {
    const wire = circuit.connections.find(w=>w.id===key);
    assert.deepEqual([wire.from,wire.to],terminals);
  }
  assert.deepEqual(circuit.contacts,[['selector.neck','selector.outN']]);
  for (const part of circuit.components.filter(c=>c.id.endsWith('BleedCap'))) {
    part.physicalStyle = {prs:'disc',cap:'film',duncan:'film',premium:'orangeDrop'}[id];
  }
  const svg = drawCircuit(circuit,{exporting:true,mode:'trace',palette:'editorial',surface:'dark'});
  assert(svg.includes('data-circuit-state="les-paul:modern:neck"'));
  for (const wire of Object.keys(route)) assert(svg.includes('data-wire="'+wire+'"'));
  for (const ref of ['neckVolume.lug2','neckPickup.hot','neckTone.lug2','selector.neck','jack.tip']) {
    assert(svg.includes('data-terminal="'+ref+'"'));
  }
  assert(!/<script|<foreignObject|onload=|\shref=/i.test(svg));
  const params = forgeResponse(circuit,241).state;
  const scene = scenes[id] = {label,svg,params,state:captureCircuitState(circuit)};
  for (const volume of [0,1,3.4,6,7,8.5,10]) for (const tone of [0,6,10]) {
    const controls = {volume,tone};
    state.controlPositions.neck = controls;
    const full = forgeResponse(applyCircuitAnalysis(circuit,state),241);
    const sample = responseFor(scene,controls);
    assert.deepEqual(sample.points,full.points);
    if (network!=='none') assert.deepEqual(sample.reference,full.reference);
    else assert.deepEqual(sample.reference,forgeResponse(applyCircuitAnalysis(circuit,{...state,
      controlPositions:{...state.controlPositions,neck:{volume,tone:10}}}),241).points);
    const target = new URL(labPath(scene,controls),'https://monolith.test');
    assert.equal(target.searchParams.get('mode'),'signal');
    const decoded = readCircuitState(target.search).state;
    assert.equal(decoded.configuration.bleed,network);
    assert.deepEqual(decoded.controlPositions.neck,controls);
    checked++;
  }
}
assert.deepEqual(scenes.duncan.params,scenes.premium.params);
assert.equal(requests,0);
const json = JSON.stringify(scenes)+'\n';
if (!process.argv.includes('--check')) writeFileSync('static/monolith/forge-scenes.json',json);
console.log('Signal Forge verified',checked,'response pairs and handoffs, no network,',gzipSync(json).length,'bytes compressed');
