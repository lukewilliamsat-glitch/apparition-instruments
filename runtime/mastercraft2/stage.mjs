import {harnessContract,capacitanceCode,visualSelection} from './architect113/contract.mjs';
import {requireCircuit} from './reference.mjs';

const focuses={neckVolume:'pot0',neckTone:'pot1',bridgeVolume:'pot2',bridgeTone:'pot3',neckCap:'cap0',bridgeCap:'cap1',
 neckBleedCap:'pot0',neckBleedResistor:'pot0',bridgeBleedCap:'pot2',bridgeBleedResistor:'pot2'};
export function focusFor(edge){
 return [edge.from,edge.to].map(x=>x.split('.')[0]).sort((a,b)=>Number(b.endsWith('Cap'))-Number(a.endsWith('Cap'))).map(x=>focuses[x]).find(Boolean)||'all';
}
export function appearance(circuit,parts){
 const c=circuit.state;
 requireCircuit(c);
 // Printed circuit references do not identify a brand or physical SKU.
 const value=id=>({assetId:'SV-002',illustrative:true,markings:[c[id]+' µF',capacitanceCode(c[id]+' µF')]});
 const look=parts?visualSelection(circuit,parts):{
  topology:harnessContract(circuit,'bleed-'+c.bleed),
  pot:{assetId:'SV-001',illustrative:true},
  capacitors:{neckCap:value('neckCap'),bridgeCap:value('bridgeCap')}
 };
 if(look.topology.incomplete||look.topology.bleeds.length!==(c.bleed==='none'?0:2))
  throw Error('Use the complete wiring diagram for this network.');
 return look;
}
export function wireViewer(host,circuit,parts){
 const canvas=host.querySelector('canvas'),toggle=host.querySelector('#mc-toggle'),mode=host.querySelector('#mc-mode');
 const note=host.querySelector('#mc-view-note'),reset=host.querySelector('#mc-reset');
 let viewer,failed=false,current='all',active=false;
 function show(on){
  active=on;
  host.querySelector("#mc-zoom").hidden=on;
  host.querySelector('#mc-drawing').hidden=on;
  host.querySelector('#mc-model').hidden=!on;
  toggle.textContent=on?'Return to diagram':'Inspect in 3D';
  toggle.setAttribute('aria-pressed',String(on));
  viewer?.setVisible(on&&!document.hidden);
  if(on)viewer?.setFocus(current);
 }
 function fallback(){
  failed=true;show(false);toggle.disabled=true;
  note.textContent='3D unavailable. The wiring diagram and all connection steps remain available.';
 }
 toggle.onclick=async()=>{
  if(active||viewer){show(!active);return}
  toggle.disabled=true;note.textContent='Loading the workshop specimens…';
  try{
   const appearanceData=appearance(circuit,parts);
   const {createViewer}=await import('../../architect113/viewer.bundle.mjs?v=118');
   show(true);
   viewer=await createViewer(canvas,{onError:fallback});
   viewer.setVisible(true);
   await viewer.update(appearanceData);
   if(failed)return;
   viewer.setFocus(current);viewer.setView(mode.value);
   toggle.disabled=false;note.textContent='';canvas.focus({preventScroll:true});
  }catch{fallback()}
 };
 mode.onchange=()=>viewer?.setView(mode.value);
 reset.onclick=()=>{viewer?.reset();viewer?.setFocus(current)};
 document.addEventListener('visibilitychange',()=>viewer?.setVisible(active&&!document.hidden));
 return edge=>{current=edge?focusFor(edge):'all';if(active)viewer?.setFocus(current)};
}
