// Prepare one non-commercial circuit using the sealed site's own Node model.
// Never ship kit/pricing dependencies to a visitor just to plot a tone curve.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {makeCircuit} from '../../static/wiring-generator/model.mjs?build=sentinel77a-c1';
import {applyCircuitAnalysis,captureCircuitState,circuitStateURL,readCircuitState} from '../../static/electronics/state/circuit-state.mjs?build=sentinel77a-c1';
import {forgeResponse} from '../../static/circuit-forge/response.mjs?v=118';
import {sample,labPath} from '../../static/monolith/response.mjs';

const circuit = makeCircuit({guitar:'les-paul',wiring:'modern',position:'neck',neckCap:'0.022',bleed:'none'});
function setting(tone) { applyCircuitAnalysis(circuit, {controlPositions:{neck:{volume:10,tone}}}); }
setting(6);
const preset = {parameters:forgeResponse(circuit,241).state,configuration:captureCircuitState(circuit)};
assert.equal(preset.parameters.toneCap,22);
assert.equal(preset.parameters.tonePot,500);
for (let step=0; step<=100; step++) {
  const tone=step/10;
  setting(tone);
  const full=forgeResponse(circuit,241);
  assert(full.supported && full.points.length===241);
  assert.deepEqual(sample(preset,tone),full.points);
  const path=labPath(preset,tone);
  assert.equal(path,circuitStateURL('/circuit-forge/',captureCircuitState(circuit),{mode:'signal'}));
  assert.equal(readCircuitState(new URL(path,'https://monolith.test').search).state.controlPositions.neck.tone,tone);
}
console.log('Signal Lab equivalence passed for 24,341 samples and all 101 outgoing links');
writeFileSync('static/monolith/les-paul.mjs','export default '+JSON.stringify(preset)+';\n');
