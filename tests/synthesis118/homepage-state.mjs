import {makeCircuit} from '../../wiring-generator/model.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {applyInstrumentValues,instrumentFromGeneratorCircuit} from '../instrument/circuit.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {conventionalSignalStudy} from './educational-truth.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

export const homepageConfiguration=Object.freeze({guitar:'tele',position:'3'});
export const demoDefaults=Object.freeze({volume:10,tone:10,bleed:'none',compare:false});
// Physical product grades share the same approved nominal electrical network.
export const demoBleeds=Object.freeze({
  none:{network:'none',label:'None'},
  prs:{network:'prs',label:'PRS style · 180 pF'},
  cap:{network:'cap',label:'Classic · 1 nF'},
  duncan:{network:'duncan',label:'Duncan style · 1 nF ∥ 150 kΩ'},
  premium:{network:'duncan',label:'Premium Orange Drop · 1 nF ∥ 150 kΩ'}
});
export function homepageCircuit(input=demoDefaults){
  if(!Object.hasOwn(demoBleeds,input.bleed))throw Error('Unsupported demonstration treble bleed.');
  const circuit=makeCircuit({...homepageConfiguration,bleed:demoBleeds[input.bleed].network});
  const instrument=instrumentFromGeneratorCircuit(circuit);
  for(const control of instrument.controls)control.position=input[control.role];
  applyInstrumentValues(circuit,instrument);
  conventionalSignalStudy(circuit);
  return circuit;
}
export function homepageStateKey(circuit){return circuit.state.guitar+':'+circuit.state.wiring+':'+circuit.state.position;}
export function homepageSpecificationKey(circuit){return JSON.stringify({configuration:circuit.state,components:circuit.components.map(p=>[p.id,p.type,p.value])});}
