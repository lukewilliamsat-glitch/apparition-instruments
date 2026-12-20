// Build from the shipped circuit model. The client imports only the numerical engine.
import {normaliseCircuitState,applyCircuitAnalysis} from '../../static/electronics/state/circuit-state.mjs';
import {makeCircuit,validateCircuit} from '../../static/wiring-generator/model.mjs';
import {generatorURL} from '../../static/wiring-generator/session.mjs';
import {circuitResponse} from '../../static/electronics/response/circuit.mjs';
import assert from 'node:assert/strict';
export function project({bleed='none',neckCap='0.022',volumePot=500,cableC=500,volume=10,tone=10}){
 const config=normaliseCircuitState({configuration:{guitar:'les-paul',position:'neck',wiring:'modern',bleed,neckCap},
 controlPositions:{neck:{volume,tone}},responseAssumptions:{cableC,channels:{neck:{volumePot}}}});
 const circuit=makeCircuit(config.configuration);validateCircuit(circuit);applyCircuitAnalysis(circuit,config);
 const report=circuitResponse(circuit,121);
 assert.equal(report.supported,true);assert.equal(report.state.volumePot,volumePot);
 return {config,model:report.state};
}
const experiment=(title,tip,link,knob,start,labels,changes)=>({title,tip,link,knob,start,labels,variants:changes.map(c=>project({...c,[knob]:start}))});
export const trials={
 bleed:experiment('Keep the highs as volume falls','Turn volume up to 10. At full volume the bypass has no voltage across it and the two curves meet. Roll back to compare the effect of 1 nF and 150 kΩ in parallel.','bleeds','volume',6,['No bleed','Parallel RC'],[{}, {bleed:'duncan'}]),
 caps:experiment('Change the tone capacitor','Roll tone down and follow the peak. The two values move the resonance to different frequencies. At 10 the tone pot limits the difference.','capacitor-values','tone',2,['22 nF','47 nF'],[{}, {neckCap:'0.047'}]),
 pots:experiment('Change the volume pot','Compare the peak near the top of the volume sweep. Changing the volume pot changes the load seen by the pickup. The tone pot stays at 500 kΩ.','values','volume',10,['250 kΩ','500 kΩ'],[{volumePot:250},{}]),
 cable:experiment('Compare two cable loads','Try the same volume setting with two cable capacitances. A shift in the peak can change the balance even with the same pickup and pots.','cable-capacitance','volume',10,['200 pF','800 pF'],[{cableC:200},{cableC:800}])
};
export const diagrams=['modern','50s','60s'].map(id=>{
 const circuit=makeCircuit({guitar:'les-paul',position:'neck',wiring:id,bleed:'none'});validateCircuit(circuit);
 const terminal=(endpoint)=>{const wire=circuit.connections.find(x=>x.from===endpoint||x.to===endpoint);
  return wire.from===endpoint?wire.to:wire.from};
 const taps=[terminal('neckCap.a'),terminal('neckCap.b'),terminal('neckTone.case')];
 taps[2]=circuit.connections.find(x=>x.to==='neckTone.case'&&x.from.startsWith('neckTone.lug')).from;
 assert(taps.every(x=>/lug[123]$/.test(x)));
 return {id,label:id==='modern'?'Modern':id,lugs:taps.map(x=>Number(x.at(-1))),url:generatorURL(circuit.state)};
});
