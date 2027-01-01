// Files contain no account data. The raw channel is kept only when its values
// reproduce the displayed outputs, without fitting a pickup or filling gaps.
import {points,parameters,evaluateSheet} from './bench-reference.mjs?v=240';
import {readSweep,repeatSweep} from './sweeps.mjs?v=245';

const format='Apparition pickup session 1';
const check=(ok,why='Choose a valid pickup session.')=>{if(!ok)throw Error(why)};
const heading='frequency_hz,output_mv,source_mv';
const lineEnd='\r\n';
const two='frequency_hz,output_mv'+lineEnd;
export const driveTemplate=()=>[heading,...points.map(f=>f+',,')].join(lineEnd)+lineEnd;
const textValue=n=>n.toFixed(Math.min(14,Math.max(1,9-Math.floor(Math.log10(n))))).replace(/\.?0+$/,'');
function correctedRows(raw,sheet){
 check(Array.isArray(raw)&&raw.length>=2&&raw.length<=points.length);
 const seen=new Set(),ref=raw.find(pair=>Array.isArray(pair)&&pair[0]===100)?.[2];
 check(ref,'Include the output and source at 100 Hz.');
 const rows=[];
 for(const pair of raw){
  check(Array.isArray(pair)&&pair.length===3);
  const [hz,out,source]=pair;
  check(points.includes(hz)&&!seen.has(hz)&&[out,source].every(n=>Number.isFinite(n)&&n>=.000001&&n<=1000000));
  seen.add(hz);
  const adjusted=hz===100?out:out*(ref/source);
  check(adjusted>=.000001&&adjusted<=1000000,'Corrected output at '+hz+' Hz is outside the input range.');
  // Keep up to ten significant digits while avoiding exponents in numeric inputs.
  const str=textValue(Number(adjusted.toPrecision(10)));
  rows.push([hz,str]);
 }
 return readSweep(two+rows.map(pair=>pair.join(',')).join(lineEnd),sheet);
}
export function readChannels(csv,sheet){
 check(typeof csv==='string'&&csv.length<=16384,'Choose a small sweep CSV.');
 const lines=csv.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
 const header=lines.shift(),sep=[',',';','\t'].find(s=>header.includes(s));
 const split=line=>line.split(sep).map(s=>s.trim().replace(/^"([^"]*)"$/,'$1').trim());
 if(!sep||split(header).map(k=>k.toLowerCase()).join(',')!==heading)return {sheet:readSweep(csv,sheet),trace:null};
 const out=[],ref=[];
 for(const [index,line] of lines.entries()){
  if(!line.trim())continue;
  const [hz,voltage,src,...extras]=split(line);
  check(src!==undefined&&!extras.length&&!!voltage===!!src,'Use three columns and supply both readings or neither on row '+(index+2)+'.');
  const row=v=>[hz,v].join(sep);
  out.push(row(voltage));ref.push(row(src));
 }
 const parse=rows=>readSweep(two.replace(',',sep)+rows.join(lineEnd),sheet).inputs;
 const output=parse(out),source=parse(ref);
 const trace=points.filter(hz=>output[hz]).map(hz=>[hz,Number(output[hz]),Number(source[hz])]);
 return {sheet:correctedRows(trace,sheet),trace};
}

function verifyTrace(sheet,trace){
 if(trace===null)return;
 const restored=correctedRows(trace,sheet);
 check(points.every(hz=>restored.inputs[hz]===sheet.inputs[hz]),'The raw source and corrected outputs do not agree.');
}
export function accuracyLimit(value,corrected=false){
 if(value==='')return null;
 check(typeof value==='string'&&value.length<=10&&/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value),'Enter the meter limit as a percentage, or leave it blank.');
 const p=Number(value.replace(',','.'))/100;
 check(p>0&&p<1,'Use a reading error above 0% and below 100%.');
 // Ratio of two readings at opposite extremes, twice for a second channel.
 return 20/Math.LN10*(Math.log1p(p)-Math.log1p(-p))*(corrected?2:1);
}
export function sessionFile({sheet,repeat=null,trace=null,repeatTrace=null,accuracy='',fixture=''}){
 const data={format,sheet,repeat,trace,repeatTrace,accuracy,fixture};
 validate(data);return JSON.stringify(data,null,2)+'\n';
}
function validate(data){
 const fields=['format','sheet','repeat','trace','repeatTrace','accuracy','fixture'];
 check(data&&Object.getPrototypeOf(data)===Object.prototype&&data.format===format&&Object.keys(data).length===fields.length&&fields.every(k=>Object.hasOwn(data,k)));
 const {sheet,repeat,trace,repeatTrace,accuracy,fixture}=data;
 check(typeof fixture==='string'&&fixture.length<=160&&!/[\x00-\x1f\x7f]/.test(fixture));
 accuracyLimit(accuracy);evaluateSheet(sheet);verifyTrace(sheet,trace);
 if(repeat!==null){repeatSweep(sheet,repeat);verifyTrace(repeat,repeatTrace)}
 else check(repeatTrace===null);
}
export function readSession(text){
 check(typeof text==='string'&&text.length<=32768);
 const parsed=JSON.parse(text);
 if(parsed?.format===format){validate(parsed);return parsed}
 evaluateSheet(parsed);
 return {sheet:parsed,repeat:null,trace:null,repeatTrace:null,accuracy:'',fixture:''};
}
export function reviewRun({sheet,repeat=null,accuracy='',trace=null,repeatTrace=null}){
 const first=evaluateSheet(sheet),pair=repeat?repeatSweep(sheet,repeat):null;
 const selected=pair?pair.rows.filter(r=>r.hz!==100&&r.gap!==null):first.rows.filter(r=>r.hz!==100&&r.measured!==null);
 const bound=accuracyLimit(accuracy,!!trace),other=pair?accuracyLimit(accuracy,!!repeatTrace):null;
 const assumed=new Set([...first.assumed,...(repeat?evaluateSheet(repeat).assumed:[])]);
 const largest=selected.length?selected.reduce((a,b)=>Math.abs(pair?a.gap:a.difference)>=Math.abs(pair?b.gap:b.difference)?a:b):null;
 const limit=bound===null?null:bound+(other??0);
 const exceeds=limit===null?[]:selected.filter(r=>Math.abs(pair?r.gap:r.difference)>limit+1e-10).map(r=>r.hz);
 return {bound,other,limit,exceeds,assumed:[...assumed].map(k=>parameters[k][0]),largest:largest?.hz??null,
  count:selected.length,missing:points.slice(1).filter(f=>!selected.some(r=>r.hz===f))};
}
