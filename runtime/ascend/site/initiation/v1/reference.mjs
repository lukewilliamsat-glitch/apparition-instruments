// A revision-one link carries only an electrical configuration, never order data.
export const wiring=Object.freeze({'50s':'50s','60s':'60s',modern:'Modern'});
export const bleed=Object.freeze({none:'None',prs:'PRS · 180 pF',cap:'Capacitor · 1 nF',duncan:'Parallel · 1 nF + 150 kΩ'});
export const caps=Object.freeze(['0.010','0.015','0.022','0.033','0.047']);
export const site='https://apparitioninstruments.co.uk';
export function requireCircuit(c){
 if(!c||!Object.hasOwn(wiring,c.wiring)||!Object.hasOwn(bleed,c.bleed)||
    typeof c.wiring!=='string'||typeof c.bleed!=='string'||!caps.includes(c.neckCap)||
    !caps.includes(c.bridgeCap)||c.wiring==='50s'&&c.bleed!=='none')
  throw Error('Choose the exact wiring, both tone values and the treble bleed.');
}
export function guidePath(c){
 requireCircuit(c);
 return '/initiation/?'+new URLSearchParams({v:'1',w:c.wiring,n:c.neckCap,b:c.bridgeCap,t:c.bleed});
}
export function decode(q){
 const c={wiring:q.get('w'),neckCap:q.get('n'),bridgeCap:q.get('b'),bleed:q.get('t')};
 if(q.get('v')!=='1'||[...q].length!==5)throw Error('Unsupported guide revision or options.');
 requireCircuit(c);
 return c;
}
export function referenceFor(symbol){
 const page=['pF','nF','µF','μF'].includes(symbol)?'reading-guitar-capacitor-codes':
  ['Ω','kΩ','MΩ'].includes(symbol)?'matching-guitar-pots-and-capacitors':null;
 return page?'/luthier-hub/'+page+'/':'/luthier-hub/';
}
export const description=c=>wiring[c.wiring]+' wiring · '+c.neckCap+' µF neck · '+c.bridgeCap+' µF bridge · Treble bleed '+bleed[c.bleed];
