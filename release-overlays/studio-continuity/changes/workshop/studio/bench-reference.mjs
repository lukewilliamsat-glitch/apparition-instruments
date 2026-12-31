// Full-volume, single passive pickup, independent of the active A/B trial.
// All model values are explicit. No inferred L, source strength or response.
import {responseAt} from '../../electronics/response/engine.mjs?build=sentinel77a-c1';
import {defaults} from '../../electronics/response/circuits.mjs?build=sentinel77a-c1';
import {pickupPresets} from '../../electronics/response/assumptions.mjs?v=sf3';
import {sounding} from './state.mjs?v=231';
export const points=[100,200,500,1000,2000,3000,4000,5000,6000,8000,10000,15000];
export const parameters={
 pickupR:['Isolated DC resistance','kΩ',0.01,1000],
 pickupL:['Inductance','H',0,100],
 testHz:['LCR test frequency','Hz',1,100000],
 pickupC:['Winding capacitance','pF',0,100000],
 volumePot:['Volume pot','kΩ',1,10000],
 tonePot:['Tone pot','kΩ',1,10000],
 toneCap:['Tone capacitor','nF',0,1000],
 cableC:['Cable capacitance','pF',0,100000],
 loadR:['Input resistance','MΩ',.001,100]
};
const ok=(value,message='This file is not a valid pickup sheet.')=>{if(!value)throw Error(message)};
const keys=(obj,names)=>ok(obj&&Object.getPrototypeOf(obj)===Object.prototype&&Object.keys(obj).length===names.length&&names.every(k=>Object.hasOwn(obj,k)));
const paramKeys=Object.keys(parameters),inputKeys=[...paramKeys,...points.map(String)];
export function blank(reference){
 const r=reference||{name:'Generic humbucker',...defaults};
 const base={name:r.name};
 for(const key of paramKeys)if(key!=='testHz')base[key]=r[key];
 return {format:'Apparition pickup sheet 1',pickup:'',base,inputs:Object.fromEntries(inputKeys.map(k=>[k,'']))};
}
export function fromGuitar(i){
 const selected=sounding(i);
 const p=i.pickups.find(x=>x.position===selected[0]);
 const fail='Choose a single pickup in full-coil mode on the Guitar tab, then try again.';
 ok(selected.length===1&&p&&p.modification==='full'&&!i.switching?.some(x=>[p.position,'both'].includes(x.pickup)&&x.position==='up'),fail);
 const controls=role=>i.controls.filter(c=>c.role===role&&c.assignments.includes(p.position));
 const [v]=controls('volume'),[t]=controls('tone');
 const spec=pickupPresets[p.assumption];
 ok(spec&&v&&controls('volume').length===1&&controls('tone').length<=1,fail);
 return blank({...spec,name:p.position.charAt(0).toUpperCase()+p.position.slice(1)+' · '+spec.label+(t?'':' · no tone control'),
  volumePot:v.pot,tonePot:t?.pot??v.pot,toneCap:t?Number((Number(t.capacitor)*1000).toFixed(5)):0,cableC:i.load.cableC,loadR:i.load.loadR});
}
function value(s,min,max,label){
 ok(typeof s==='string'&&s.length<=16);
 if(!s.trim())return null;
 const n=Number(s.trim().replace(',','.'));
 ok(/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s.trim())&&Number.isFinite(n)&&n>=min&&n<=max,label+' needs a number between '+min+' and '+max+'.');
 return n;
}
const validName=s=>typeof s==='string'&&s.length<=72&&!/[\u0000-\u001f\u007f]/.test(s);
export function evaluateSheet(sheet){
 keys(sheet,['format','pickup','base','inputs']);
 ok(sheet.format==='Apparition pickup sheet 1'&&validName(sheet.pickup));
 keys(sheet.base,['name',...paramKeys.filter(k=>k!=='testHz')]);ok(validName(sheet.base.name));
 keys(sheet.inputs,inputKeys);
 const used=[],assumed=[],circuit={...defaults,type:'none',volume:10,tonePosition:10};
 let testHz=null;
 for(const [key,[label,unit,min,max]] of Object.entries(parameters)){
  const x=value(sheet.inputs[key],min,max,label+' ('+unit+')');
  if(key==='testHz'){testHz=x;continue}
  const fallback=sheet.base[key];
  ok(Number.isFinite(fallback)&&fallback>=min&&fallback<=max);
  if(x===null)assumed.push(key);else used.push(key);
  circuit[key]=x??fallback;
 }
 ok(used.includes('pickupL')===(testHz!==null),'For an inductance reading, enter both henries and the LCR test frequency.');
 if(circuit.toneCap===0){
  const group=used.includes('tonePot')?used:assumed;
  group.splice(group.indexOf('tonePot'),1);
 }
 const level=f=>20*Math.log10(Math.hypot(...responseAt(circuit,f)));
 const levels=points.map(f=>value(sheet.inputs[f],.000001,1000000,f+' Hz level in mV'));
 const ref=level(100),baseline=levels[0];
 const predict=f=>level(f)-ref;
 const rows=points.map((hz,i)=>{
  const model=predict(hz),mv=levels[i];
  const measured=baseline!==null&&mv!==null?20*Math.log10(mv/baseline):null;
  return {hz,model,measured,difference:measured===null?null:measured-model};
 });
 const compared=rows.slice(1).filter(x=>x.measured!==null);
 const rms=compared.length?Math.sqrt(compared.reduce((s,r)=>s+r.difference**2,0)/compared.length):null;
 const largest=compared.reduce((a,r)=>!a||Math.abs(r.difference)>Math.abs(a.difference)?r:a,null);
 const curve=Array.from({length:201},(_,k)=>{const hz=100*150**(k/200);return {hz,model:predict(hz)}});
 return {circuit,used,assumed,testHz,rows,rms,largest,curve,count:compared.length,needsBaseline:!baseline&&levels.some(x=>x!==null)};
}
