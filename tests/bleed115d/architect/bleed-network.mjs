const products = Object.freeze({
  'bleed-cap':['film',false],
  'bleed-prs':['disc',false],
  'bleed-duncan':['film',true],
  'bleed-premium':['orangeDrop',true],
});

export function resolveBleeds(circuit,productId){
  const configuration=products[productId];
  if(!configuration || circuit.state.wiring==='50s') return [];
  const [style,parallel]=configuration;
  const result=[];
  for(const channel of ['neck','bridge']){
    const cap=channel+'BleedCap', resistor=channel+'BleedResistor';
    const volume=channel+'Volume';
    const wires=circuit.connections.filter(edge=>edge.network==='auxiliary');
    const connected=(a,b)=>wires.some(edge=>edge.from===a&&edge.to===b||edge.from===b&&edge.to===a);
    const parts=new Map(circuit.components.map(part=>[part.id,part]));
    if(parts.get(cap)?.type!=='capacitor' || !connected(volume+'.lug3',cap+'.a') || !connected(cap+'.b',volume+'.lug2')) continue;
    if(parallel && (parts.get(resistor)?.type!=='resistor' || !connected(cap+'.a',resistor+'.a') || !connected(cap+'.b',resistor+'.b'))) continue;
    if(!parallel && parts.has(resistor)) continue;
    const expected=new Set([volume+'.lug3',volume+'.lug2',cap+'.a',cap+'.b',...(parallel?[resistor+'.a',resistor+'.b']:[])]);
    const network=wires.filter(edge=>edge.from.startsWith(cap+'.')||edge.to.startsWith(cap+'.')||edge.from.startsWith(resistor+'.')||edge.to.startsWith(resistor+'.'));
    if(network.length!==(parallel?4:2)||network.some(edge=>!expected.has(edge.from)||!expected.has(edge.to)))continue;
    result.push({channel,style,parallel,cap,resistor:parallel?resistor:null,lugs:[3,2]});
  }
  return result;
}

