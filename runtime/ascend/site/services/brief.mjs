import {pickupName} from '../electronics/response/assumptions.mjs?v=sf3';
import {readProject} from '../electronics/state/project.mjs';
import {instrumentFamily,instrumentFamilies} from '../electronics/instrument/configuration.mjs';
// Import a readable specification, never account metadata, model names, notes,
// arbitrary extensions or a private workbench token. No request is sent here.
export function brief(search){
 const q=new URLSearchParams(search);q.delete('wp');
 const e=readProject(q.toString()).project?.electronics;
 if(!e)throw Error('Invalid design');
 const i=e.instrument;
 let lines;
 if(i){
  const family=instrumentFamilies[instrumentFamily(i)]||'Custom';
  lines=[family+' · '+i.layout+' · '+i.controlLayout+' · '+i.wiring+' wiring · '+i.selector.family,
   ...i.pickups.map(p=>p.position+' '+p.type+' · '+pickupName(p.assumption)+' · '+p.modification),
   ...i.controls.map(c=>c.assignments.join('/')+' '+c.role+' · '+c.pot+' kΩ'+(c.role==='tone'?' · '+c.capacitor+' µF':' · bleed '+(c.bleed||'none')))];
 }else{
  const c=e.configuration;
  lines=['Les Paul-style · '+c.wiring+' wiring',...['neck','bridge'].map(k=>{
   const a=e.responseAssumptions.channels[k];
   return k+' · '+pickupName(a.pickup)+' · '+a.volumePot+' kΩ volume · '+a.tonePot+' kΩ tone · '+c[k+'Cap']+' µF · bleed '+(c.volumeBleeds?.[k]||c.bleed||'none');
  })];
 }
 return ['Signal Forge · proposed circuit',...lines,'Please confirm compatibility and switching.'].join('\n');
}
