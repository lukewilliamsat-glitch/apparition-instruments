// Compare measurements with each unit's own electrical model. Do not fit, interpolate
// or write a preset. The meter-only envelope covers both runs at their extreme limits.
import {evaluateSheet,points,parameters,blank} from './bench-reference.mjs?v=240';
import {readSession,accuracyLimit,readChannels,sessionFile} from './pickup-session.mjs?v=247';
const ensure=(ok,reason)=>{if(!ok)throw Error(reason)};
const normal=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const stamp=rows=>JSON.stringify([...rows].sort((a,b)=>a[0]-b[0]));
const channel=(rows,hz)=>{
 const [,out0,in0]=rows.find(r=>r[0]===100),p=rows.find(r=>r[0]===hz);
 return p?20*Math.log10((p[1]/p[2])/(out0/in0)):null;
};
const eps=1e-9;
export const names={missing:'Incomplete',repeat:'Repeat differs',setup:'Review setup',high:'Above model',low:'Below model',mixed:'No common direction'};
export function compareUnits(files){
 ensure(Array.isArray(files)&&files.length>=2&&files.length<=8,'Choose two to eight saved sessions together.');
 const seen=new Set(),traces=new Set(),warnings=new Set();
 const units=files.map((text,index)=>{
  const letter='ABCDEFGH'[index];
  let run;
  try{run=readSession(text)}catch{throw Error(letter+' · Choose an intact pickup session JSON file.')}
  const {sheet,repeat,trace,repeatTrace,fixture,accuracy}=run;
  ensure(repeat&&trace&&repeatTrace,letter+' · Include both runs with their raw output and source channels.');
  const key=normal(sheet.pickup);
  ensure(key&&key===normal(repeat.pickup),letter+' · Give the same pickup name to both runs for this unit.');
  ensure(!seen.has(key),letter+' · Give each physical unit a different name.');seen.add(key);
  for(const raw of [trace,repeatTrace]){
   const mark=stamp(raw);
   if(traces.has(mark))warnings.add('Two raw sweeps are identical. Check for a reused run.');
   traces.add(mark);
  }
  const meter=accuracyLimit(accuracy,true),first=evaluateSheet(sheet),second=evaluateSheet(repeat);
  const missing=[...new Set([...first.assumed,...second.assumed])];
  if(missing.length)warnings.add(letter+' · Assumed values include '+missing.map(k=>parameters[k][0].toLowerCase()).join(', ')+'.');
  if(!normal(fixture))warnings.add(letter+' · Add fixture notes to check the setup.');
  if(meter===null)warnings.add(letter+' · Enter the meter limit to assess agreement.');
  const measurements=first.rows.slice(1).map(({hz,model})=>{
   const first=channel(trace,hz),repeat=channel(repeatTrace,hz);
   if(first===null||repeat===null)return null;
   const a=first-model,b=repeat-model;
   return {hz,model,a,b,gap:b-a,lo:meter===null?null:Math.min(a,b)-meter,hi:meter===null?null:Math.max(a,b)+meter,
    stable:meter===null?null:Math.abs(a-b)<=2*meter+eps};
  });
  return {letter,name:sheet.pickup.trim(),ref:sheet.base.name,fixture:fixture.trim(),meter,measurements,inputs:first.circuit,testHz:first.testHz};
 });
 const ref=units[0];
 for(const unit of units.slice(1)){
  if(normal(unit.fixture)!==normal(ref.fixture))warnings.add('Fixture descriptions differ. Check the driver, gain and geometry.');
  if(normal(unit.ref)!==normal(ref.ref))warnings.add('Different pickup references. Check model, position and coil connection.');
  for(const k of ['volumePot','tonePot','toneCap','cableC','loadR','testHz']){
   if(k==='tonePot'&&unit.inputs.toneCap===0&&ref.inputs.toneCap===0)continue;
   const same=k==='testHz'?unit.testHz===ref.testHz:unit.inputs[k]===ref.inputs[k];
   if(!same)warnings.add(parameters[k][0]+' differs between units.');
  }
 }
 const rows=points.slice(1).map((hz,i)=>{
  const cells=units.map(u=>u.measurements[i]),valid=cells.filter(Boolean);
  const full=valid.length===units.length;
  const bounded=full&&valid.every(v=>v.lo!==null);
  const lo=bounded?Math.min(...valid.map(v=>v.lo)):null,hi=bounded?Math.max(...valid.map(v=>v.hi)):null;
  const status=!full?'missing':valid.some(v=>v.stable===false)?'repeat':warnings.size||!bounded?'setup':lo>eps?'high':hi< -eps?'low':'mixed';
  return {hz,cells,lo,hi,status,count:valid.length};
 });
 const common=rows.filter(r=>r.status!=='missing').length;
 const flags=rows.filter(r=>r.status==='high'||r.status==='low').map(r=>r.hz);
 return {units,warnings:[...warnings],rows,common,flags};
}
export function unitCSV(result,example){
 const row=['source','frequency_hz','units_with_both_runs','status','envelope_low_db','envelope_high_db'];
 for(const {letter:k} of result.units)for(const text of ['model_db','first_residual_db','repeat_residual_db','gap_db','meter_limit_db'])row.push(k+'_'+text);
 const num=x=>x==null?'':x.toFixed(9);
 const lines=result.rows.map(r=>[example?'synthetic':'sessions',r.hz,r.count,r.status,num(r.lo),num(r.hi),
  ...r.cells.flatMap((v,i)=>[num(v?.model),num(v?.a),num(v?.b),num(v?.gap),num(result.units[i].meter)])]);
 return [row,...lines].map(line=>line.join(',')).join('\r\n')+'\r\n';
}
export function examples(){
 return [0,1,2].map(index=>{
  const sheet=blank();sheet.pickup='Example '+(index+1);
  for(const key of Object.keys(parameters))sheet.inputs[key]=String(key==='testHz'?1000:sheet.base[key]);
  sheet.inputs.pickupR=String(8+index/10);
  const {rows}=evaluateSheet(sheet);
  function make(n){
   const raw=['frequency_hz,output_mv,source_mv'];
   for(const {hz,model} of rows){
    if(n&&index===2&&hz===15000)continue;
    const gap=hz===4000?.9:hz===6000?-.85:hz===8000&&index===1&&n?1.5:0;
    const shift=hz===100?0:gap+index*.015+n*.04;
    const source=8+index+n+(hz/5000);
    raw.push([hz,(source*10**((model+shift)/20)).toFixed(6),source.toFixed(4)].join(','));
   }
   return readChannels(raw.join('\n'),sheet);
  }
  const first=make(0),repeat=make(1);
  return sessionFile({...first,repeat:repeat.sheet,repeatTrace:repeat.trace,accuracy:'0.5',fixture:'Synthetic test · identical load'});
 });
}
