// All pass/fail decisions and cross-products use integer arithmetic. The
// existing two/four-part worksheet is also used for independent final checks.
import {matching} from './numbers.mjs?v=grimoire-c1f2e23110e0fe03';
export const units=['nF','µF','pF','kΩ','Ω'];
const validate=(ok,note)=>{if(!ok)throw new Error(note)};
const form=/^(?:\d{1,7}(?:\.\d{1,6})?|\.\d{1,6})$/;
const scaled=s=>{const [a,b='']=s.split('.');return BigInt(a+b.padEnd(6,'0'))};
function number(s,note){
 validate(typeof s==='string'&&form.test(s)&&scaled(s)>0n,note+' needs a positive reading with up to six decimal places.');
 return s.startsWith('.')?'0'+s:s;
}
export function parseReadings(raw){
 validate(typeof raw==='string'&&raw.length<=60000,'Choose a list up to 60,000 characters.');
 const labels=new Set(),rows=[];
 let heading=true;
 for(const [line,s] of raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/).entries()){
  const text=s.trim();
  if(!text)continue;
  if(heading&&/^(?:label|id|bag)[,;\t ]+\s*(?:value|reading|measured)$/i.test(text)){heading=false;continue}
  heading=false;
  const n=line+1;
  const match=/^([a-z][a-z0-9_.-]{0,23})(?:\s*[,;]\s*|\s+)(\S+)$/i.exec(text);
  const label=match?.[1]||'Bag-'+String(rows.length+1).padStart(3,'0');
  const value=number(match?.[2]||text,'Line '+n);
  validate(!labels.has(label.toLowerCase()),'Line '+n+' repeats '+label+'. Give each bag its own label.');
  labels.add(label.toLowerCase());rows.push({label,value,n:scaled(value),index:rows.length});
  validate(rows.length<=1000,'Split this list into batches of at most 1,000 parts.');
 }
 validate(rows.length>0,'Enter some measured values first.');
 return rows;
}
const lower=(a,b)=>a.n*b.d<b.n*a.d;
const zero={n:0n,d:1n};
const pct=f=>100*Number(f.n)/Number(f.d);
// Any feasible sets can be uncrossed. At a fixed maximum ratio, the kth
// sorted maximum fits under the cap of the kth sorted minimum. Repacking
// each consecutive block only raises minima or lowers maxima. Closing holes
// within a block from its first member can therefore only improve the result.
// Pass one finds maximum cardinality, then the smallest possible worst ratio.
// Pass two holds that ratio fixed while minimising total absolute range.
function choose(rows,size,cap,sum){
 const best=[{count:0,worst:zero,span:0n}];
 for(let i=1;i<=rows.length;i++){
  let winner=best[i-1];
  if(i>=size){
   const first=i-size,low=rows[first].n;
   const ratio={n:rows[i-1].n-low,d:low};
   if(!lower(cap,ratio)){
    const prev=best[first],count=prev.count+1;
    const worst=lower(prev.worst,ratio)?ratio:prev.worst,span=prev.span+ratio.n;
    if(count>winner.count||count===winner.count&&(sum?span<winner.span:lower(worst,winner.worst))){
     winner={count,worst,span,prev,first,ratio};
    }
   }
  }
  best.push(winner);
 }
 return best.at(-1);
}
export function calculate(input){
 const {unit,size,spec,limit,raw}=input;
 validate(units.includes(unit)&&[2,4].includes(size),'Choose one unit and pairs or quads.');
 const ideal=number(input.ideal,'Nominal');
 for(const [name,v,top] of [['Tolerance',spec,100],['Match limit',limit,20]]){
  validate(typeof v==='string'&&/^\d{1,3}(?:\.\d{1,2})?$/.test(v)&&Number(v)<=top,name+' needs 0 to '+top+'% with up to two decimal places.');
 }
 const target=scaled(ideal),from=scaled(spec),max=scaled(limit),hundred=100000000n;
 const range=[Number(target*(hundred-from))/1e14,Number(target*(hundred+from))/1e14];
 const rows=parseReadings(raw);
 const inside=[],outside=[];
 for(const row of rows){
  const delta=row.n-target;
  row.deviation=Number(delta)*100/Number(target);
  ((delta<0n?-delta:delta)*hundred<=target*from?inside:outside).push(row);
 }
 inside.sort((a,b)=>a.n<b.n?-1:a.n>b.n?1:a.index-b.index);
 const goal=choose(inside,size,{n:max,d:hundred},false);
 let cursor=choose(inside,size,goal.worst,true);
 validate(goal.count===cursor.count,'Choose a different match limit and retry.');
 const groups=[],used=new Set();
 while(cursor.prev){
  const members=inside.slice(cursor.first,cursor.first+size);
  const proof=matching(ideal,spec,limit,members.map(r=>r.value));
  validate(proof.within&&proof.inside.every(Boolean),'Double-check limits before matching.');
  members.forEach(r=>used.add(r.index));
  groups.push({members,percent:proof.percent});
  cursor=cursor.prev;
 }
 groups.reverse();
 return {settings:{unit,size,ideal,spec,limit},range,groups,held:inside.filter(r=>!used.has(r.index)),outside,
  worst:goal.count?pct(goal.worst):null,total:rows.length};
}
export function exportMatches(result){
 const {unit,size,ideal,spec,limit}=result.settings;
 const lines=[['Group','Bag','Measured','Unit','Nominal','Tolerance %','Match limit %','Deviation %','Spread %']];
 const row=(name,r,gap='')=>lines.push([name,r.label,r.value,unit,ideal,spec,limit,r.deviation.toFixed(6),gap]);
 result.groups.forEach((g,i)=>g.members.forEach(r=>row((size===2?'Pair ':'Quad ')+(i+1),r,g.percent.toFixed(6))));
 result.held.forEach(r=>row('Unpaired',r));
 result.outside.forEach(r=>row('Outside tolerance',r));
 return '\uFEFF'+lines.map(r=>r.join(',')).join('\r\n')+'\r\n';
}
export function saveBatch(value){
 calculate(value);
 const {unit,size,ideal,spec,limit,raw}=value;
 return JSON.stringify({type:'apparition.component-batch',version:1,unit,size,ideal,spec,limit,raw},null,2)+'\n';
}
export function restoreBatch(text){
 validate(typeof text==='string'&&text.length<=130000,'Choose a smaller file.');
 const data=JSON.parse(text);
 validate(data?.type==='apparition.component-batch'&&data.version===1,'Choose an Apparition batch file.');
 const {unit,size,ideal,spec,limit,raw}=data,value={unit,size,ideal,spec,limit,raw};
 calculate(value);return value;
}
