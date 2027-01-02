import {validateReadings,retain,gapChanges} from './gaps.mjs';
import {verifySpec,targets,settingsDiff,sync} from '../harness/spec.mjs';
import {encode,decode,example} from '../../circuit-forge/iv/model.mjs';
import {layouts} from '../aftercare/model.mjs';
import {labels} from '../../workshop/tunings.mjs';
import {sets} from '../../workshop/studio/tension.mjs';
export const initial=()=>({family:'other',tuning:'standard',bass:25,treble:25,frets:22,neutral:8,nut:43,spread:35,bridge:52,set:'EXL110',rig:encode(example('generic')),studio:''});
export const stages={current:'Installed',plan:'Planned',trial:'Trial',service:'Service'};
export const packs=Object.fromEntries(sets.map(s=>[s.id,s.id+' · '+s.gauges.at(-1)+'–'+s.gauges[0]]));
export const bounds={bass:[20,32],treble:[20,32],frets:[12,30],neutral:[0,30],nut:[32,60],spread:[25,54],bridge:[37,80]};
export const names={family:'Layout',tuning:'Tuning',bass:'Bass scale · in',treble:'Treble scale · in',frets:'Frets',neutral:'Neutral fret',nut:'Nut width · mm',spread:'Outer string centres at nut · mm',bridge:'Bridge spread · mm',set:'String set'};
const line=(s,len)=>typeof s==='string'&&s.length<=len&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s);
const only=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(x);
const unique=a=>Array.isArray(a)&&a.every(v=>id(v?.id))&&new Set(a.map(v=>v.id)).size===a.length;
export const pick=(k,v)=>({family:layouts,tuning:labels,set:packs})[k]?.[v]??String(v);
export function validate(cfg){
 const linked=Object.hasOwn(cfg,'harness');
 if(!only(cfg,[...Object.keys(names),'rig','studio',...(linked?['harness']:[]),...(Object.hasOwn(cfg,'measurements')?['measurements']:[])])||!Object.hasOwn(layouts,cfg.family)||!Object.hasOwn(labels,cfg.tuning)||!Object.hasOwn(packs,cfg.set)||!['family','tuning','set'].every(k=>typeof cfg[k]==='string'))throw Error('Check the layout, tuning and strings.');
 for(const [k,[min,max]] of Object.entries(bounds))if(!Number.isFinite(cfg[k])||cfg[k]<min||cfg[k]>max)throw Error(names[k]+' must be between '+min+' and '+max+'.');
 if(!Number.isInteger(cfg.frets)||!Number.isInteger(cfg.neutral)||cfg.neutral>cfg.frets)throw Error('Choose a whole fret in the layout for the neutral position.');
 if(cfg.spread>cfg.nut-3)throw Error('Allow at least 1.5 mm from each outer string centre to the nut edge.');
 const pair=decode(cfg.rig);
 if(!pair||pair.tuning!==cfg.tuning)throw Error('Use a valid pickup comparison in the selected tuning.');
 if(Object.hasOwn(cfg,'measurements'))validateReadings(cfg.measurements,pair);
 if(linked)verifySpec(cfg.harness,targets(pair));
 if(cfg.studio!==''&&!(typeof cfg.studio==='string'&&/^#rs1\.[A-Za-z0-9_-]{1,7195}$/.test(cfg.studio)))throw Error('Choose a valid Studio setup.');
 return cfg
}
export function retune(config,tuning){
 const pair=decode(config.rig);if(!pair)throw Error('Check the circuit link.');
 return {...config,tuning,rig:encode({...pair,tuning})}
}
export function valid(rows){
 try{
  if(!unique(rows)||rows.length>24||new TextEncoder().encode(JSON.stringify(rows)).length>350000)return false;
  return rows.every(p=>only(p,['id','name','service','history'])&&line(p.name,90)&&p.name.trim()&&(p.service===''||id(p.service))&&
   unique(p.history)&&p.history.length>0&&p.history.length<=30&&p.history.every(h=>
    only(h,['id','time','label','stage','notes','config'])&&line(h.time,30)&&new Date(h.time).toISOString()===h.time&&
    line(h.label,85)&&h.label.trim()&&typeof h.stage==='string'&&Object.hasOwn(stages,h.stage)&&line(h.notes,480)&&!!validate(h.config)))
 }catch{return false}
}
export function version(config,label,stage='plan',notes=''){
 if(config.measurements){
  config={...config,measurements:retain(decode(config.rig),config.measurements)};
  if(!config.measurements)delete config.measurements
 }
 if(config.harness){
  config={...config,harness:sync(config.harness,decode(config.rig))};
  if(!config.harness)delete config.harness
 }
 return {id:crypto.randomUUID(),time:new Date().toISOString(),label:label.trim(),stage,notes:notes.trim(),config:validate(config)}
}
export function append(rows,id,rev){
 const item=rows.find(p=>p.id===id);
 if(!item)throw Error('Choose a project first.');
 if(item.history.length>=30)throw Error('Thirty versions saved. Export the project and start a new copy.');
 const out=rows.map(p=>p!==item?p:{...p,history:[rev,...p.history]});
 if(!valid(out))throw Error('Check fields and available project space.');
 return out
}
export function compare(a,b){
 const result=[...settingsDiff(a.harness,b.harness),...gapChanges(a.measurements,b.measurements)];
 for(const k of Object.keys(names))if(a[k]!==b[k])result.push([names[k],pick(k,a[k]),pick(k,b[k])]);
 if(a.studio!==b.studio)result.push(['Studio setup',a.studio?'Attached':'None',b.studio?'Different setup':'None']);
 const left=decode(a.rig),right=decode(b.rig);
 const values={id:'Profile',mode:'Coils',volume:'Volume',tone:'Tone',volPot:'Volume kΩ',tonePot:'Tone kΩ',cap:'Cap nF',bleed:'Bleed',wire:'Wiring',cable:'Cable pF',amp:'Load MΩ',r:'DCR kΩ',l:'L H',c:'Winding pF',coupling:'Coupling'};
 for(const side of ['a','b'])for(const [k,t] of Object.entries(values)){
  if(left[side][k]!==right[side][k])result.push([side.toUpperCase()+' · '+t,left[side][k],right[side][k]])
 }
 return result
}
export function readFile(text){
 if(typeof text!=='string'||text.length>400000)throw Error('Use a project file under 400 kB.');
 const data=JSON.parse(text);
 if(!only(data,['format','project'])||data.format!=='apparition-project-1'||!valid([data.project]))throw Error('The project file did not pass its checks.');
 return data.project
}
export function merge(rows,project){
 if(!valid(rows)||!valid([project]))throw Error('Check the saved project.');
 const next=[project,...rows.filter(p=>p.id!==project.id)];
 if(!valid(next))throw Error('Project limit reached. Export a copy before removing a project.');
 return next
}

export function starter(family,tuning){
 const cfg=initial(),single=['te','st'].includes(family);
 const {a,b}=example(single?'single':'generic');
 return {...cfg,family,tuning,rig:encode({a,b:{...b,mode:a.mode,cable:a.cable,bleed:'duncan'},tuning,side:1})}
}
