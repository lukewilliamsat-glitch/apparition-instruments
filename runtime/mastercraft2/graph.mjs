import {makeCircuit,validateCircuit} from './wiring-generator/model.mjs';
import {workshopGuide} from './wiring-generator/build-guide.mjs';
import {requireCircuit,guidePath} from './reference.mjs';
export function createGraph(c,options={}){
 requireCircuit(c);
 const circuit=makeCircuit({...options,guitar:'les-paul',wiring:c.wiring,neckCap:c.neckCap,bridgeCap:c.bridgeCap,bleed:c.bleed});
 if(!validateCircuit(circuit)||['wiring','neckCap','bridgeCap','bleed'].some(k=>circuit.state[k]!==c[k]))
  throw Error('No exact diagram for this configuration.');
 const guide=workshopGuide(circuit);
 const list=guide.groups.flatMap(g=>g.connections);
 if(new Set(list.map(x=>x.id)).size!==circuit.connections.length||
    circuit.connections.some(edge=>!list.some(x=>x.id===edge.id&&x.from===edge.from&&x.to===edge.to)))
  throw Error('Check the individual connections in the generator.');
 const query='?g='+encodeURIComponent(JSON.stringify(circuit.state));
 return {circuit,guide,guideURL:guidePath(c),generator:'/wiring-generator/'+query,article:'/luthier-hub/les-paul-installation/'+query};
}
