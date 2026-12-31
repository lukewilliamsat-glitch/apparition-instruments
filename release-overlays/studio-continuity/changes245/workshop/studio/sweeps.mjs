import {points,parameters,evaluateSheet} from './bench-reference.mjs?v=240';

// Import only numeric, constant-source data. No interpolation, code, metadata or automatic unit guesses.
const requireValue=(ok,message)=>{if(!ok)throw Error(message)};
const table=rows=>rows.map(r=>r.join(',')).join('\r\n')+'\r\n';
const header=['frequency_hz','output_mv'];
export function template(){
 return table([header,...points.map(f=>[f,''])]);
}
export function readSweep(raw,sheet){
 requireValue(typeof raw==='string'&&raw.length<=16384,'Choose a small CSV made from the sweep template.');
 evaluateSheet(sheet);
 const lines=raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
 const first=lines.shift(),sep=[',',';','\t'].find(c=>first.includes(c));
 const split=line=>line.split(sep).map(s=>s.trim().replace(/^"([^"]*)"$/,'$1').trim());
 requireValue(sep&&split(first).map(s=>s.toLowerCase()).join('|')===header.join('|'),'Use the template headings frequency_hz and output_mv.');
 const inputs={...sheet.inputs},seen=new Set();
 for(const hz of points)inputs[hz]='';
 for(const [i,line] of lines.entries()){
  if(!line.trim())continue;
  const data=split(line),hz=Number(data[0].replace(',','.'));
  requireValue(data.length===2&&/^\d+(?:[.,]0+)?$/.test(data[0])&&points.includes(hz),'Check row '+(i+2)+'. Use two columns and a frequency from the template.');
  requireValue(!seen.has(hz),'Repeated frequency at '+hz+' Hz. Keep one row per frequency.');
  seen.add(hz);
  const v=data[1].replace(',','.');
  requireValue(!v||/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)&&v.length<=16&&Number(v)>=.000001&&Number(v)<=1000000,'Check the mV reading at '+hz+' Hz. Leave missing readings blank.');
  inputs[hz]=v;
 }
 const out={...sheet,inputs};
 requireValue(evaluateSheet(out).count>0,'Include 100 Hz and at least one other measured level in mV.');
 return out;
}
const read=v=>v.trim()?Number(v.replace(',','.')):null;
const rms=values=>Math.sqrt(values.reduce((sum,n)=>sum+n*n,0)/values.length);
export function repeatSweep(sheet,repeat){
 const first=evaluateSheet(sheet),next=evaluateSheet(repeat);
 requireValue(first.count&&next.count,'Each sweep needs 100 Hz and at least one other reading.');
 for(const key of Object.keys(parameters)){
  const same=key==='testHz'?first.testHz===next.testHz:first.circuit[key]===next.circuit[key];
  if(key==='tonePot'&&first.circuit.toneCap===0&&next.circuit.toneCap===0)continue;
  requireValue(same,'Different '+parameters[key][0].toLowerCase()+'. Use the same circuit for a repeat.');
 }
 const rows=first.rows.map((a,i)=>{
  const b=next.rows[i],both=a.measured!==null&&b.measured!==null;
  return {hz:a.hz,first:a,repeat:b,gap:both?b.measured-a.measured:null};
 });
 const shared=rows.filter(row=>row.hz!==100&&row.gap!==null);
 requireValue(shared.length>0,'The sweeps need at least one common frequency above 100 Hz.');
 const largest=shared.reduce((a,b)=>Math.abs(a.gap)>=Math.abs(b.gap)?a:b);
 return {rows,largest,shared:shared.length,firstRms:rms(shared.map(r=>r.first.difference)),
  nextRms:rms(shared.map(r=>r.repeat.difference)),gapRms:rms(shared.map(r=>r.gap)),
  levelShift:20*Math.log10(read(repeat.inputs[100])/read(sheet.inputs[100])),
  identityWarning:!sheet.pickup.trim()||sheet.pickup.trim()!==repeat.pickup.trim(),
  missing:first.count+next.count-2*shared.length};
}
export function report(sheet,repeat=null){
 const data=evaluateSheet(sheet),two=repeat?repeatSweep(sheet,repeat):null;
 requireValue(data.count,'A results file needs two or more levels, including 100 Hz.');
 const db=n=>n===null?'':Number(n.toFixed(6));
 const fields=['frequency_hz','model_db','output_mv','measured_db','measured_minus_model_db'];
 if(two)fields.push('repeat_mv','repeat_db','repeat_minus_model_db','repeat_minus_first_db');
 return table([fields,...data.rows.map(({hz,model,measured,difference},i)=>{
  const cols=[hz,db(model),read(sheet.inputs[hz]),db(measured),db(difference)];
  const row=two?.rows[i];
  if(row)cols.push(read(repeat.inputs[hz]),db(row.repeat.measured),db(row.repeat.difference),db(row.gap));
  return cols;
 })]);
}
