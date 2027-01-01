// All resistances in kΩ. Ideal source and resistive shunt at the wiper.
export const stops=Array.from({length:11},(_,n)=>n);
export const references={linear:'Linear',audio:'10% at halfway',gentle:'30% at halfway',reverse:'90% at halfway'};
export const trim=n=>Number(n.toFixed(5));
export function sample(curve,total=500){
 if(!Object.hasOwn(references,curve)||!Number.isFinite(total)||total<.01||total>10000)throw Error('Check the example and total resistance.');
 const mid={linear:.5,audio:.1,gentle:.3,reverse:.9}[curve];
 return {total,points:stops.map(i=>trim(total*(i/10)**(Math.log(mid)/Math.log(.5))))}
}
export const example=()=>({a:sample('audio'),b:sample('linear'),load:1000});
function check(p,side){
 if(!p||!Number.isFinite(p.total)||p.total<.01||p.total>10000)throw Error('Enter the total resistance of '+side+' between 0.01 and 10,000 kΩ.');
 if(!Array.isArray(p.points)||p.points.length!==11||p.points.filter(v=>v!==null).length<3||[0,5,10].some(i=>p.points[i]===null))throw Error('Enter readings at 0, 5 and 10 for '+side+'. Other positions are optional.');
 if(p.points.some(v=>v!==null&&(!Number.isFinite(v)||v<0||v>p.total)))throw Error('Readings for '+side+' must be between zero and its total. Check your units and meter connections.');
 const valid=p.points.filter(v=>v!==null);
 if(valid.some((v,i)=>i&&valid[i-1]>v))throw Error('The '+side+' trace falls as you turn up. Check the end terminal and repeat any falling reading. Do not smooth out a faulty track.');
 if(p.points[0]===p.points[10])throw Error('No change on '+side+'. Check that one probe is on the wiper.');
}
export function validate(model){
 if(!model||!Number.isFinite(model.load)||model.load<0||model.load>100000||model.load>0&&model.load<.001)throw Error('Use an open circuit or a load from 0.001 to 100,000 kΩ.');
 check(model.a,'A');check(model.b,'B');return true
}
export function validLibrary(rows){
 try{return Array.isArray(rows)&&rows.length<=32&&new Set(rows.map(r=>r.id)).size===rows.length&&rows.every(r=>typeof r.id==='string'&&/^[a-z0-9-]{1,70}$/i.test(r.id)&&typeof r.label==='string'&&r.label.trim().length>0&&r.label.length<=80&&validate(r.value))}
 catch{return false}
}
export function resistance(p,pos){
 if(!Number.isFinite(pos)||pos<0||pos>10)throw Error('Use a rotation from 0 to 10.');
 let lo=Math.floor(pos),hi=Math.ceil(pos);
 while(lo>0&&p.points[lo]===null)lo--;
 while(hi<10&&p.points[hi]===null)hi++;
 return lo===hi?p.points[lo]:p.points[lo]+(p.points[hi]-p.points[lo])*(pos-lo)/(hi-lo);
}
export const ratio=(total,bottom,load=0)=>bottom/(total+(load?bottom*(total-bottom)/load:0));
export const db=volts=>volts===0?null:20*Math.log10(volts);
export function at(model,pos){
 const point=p=>{
  const ohms=resistance(p,pos),gain=ratio(p.total,ohms,model.load);
  return {ohms,gain,db:db(gain),direct:Number.isInteger(pos)&&p.points[pos]!==null}
 };
 const a=point(model.a),b=point(model.b);
 return {pos,a,b,gap:Math.abs(a.gain-b.gain)*100,difference:a.db===null||b.db===null?null:Math.abs(a.db-b.db)}
}
// The physical markings are approximate. Use the nearest tenth of a turn
// on the 0–10 scale and show the actual output error for that setting.
export function nearest(model,position,from){
 const target=at(model,position)[from].gain;
 const pot=from==='a'?model.b:model.a;
 const output=pos=>ratio(pot.total,resistance(pot,pos),model.load);
 const epsilon=1e-12;
 if(target<output(0)-epsilon||target>output(10)+epsilon)return null;
 let best=null;
 for(let i=0;i<=100;i++){
  const pos=i/10,gain=output(pos),error=Math.abs(gain-target);
  if(!best||error<best.error-epsilon||Math.abs(error-best.error)<=epsilon&&Math.abs(pos-position)<Math.abs(best.pos-position)){
   best={pos,gain,error}
  }
 }
 return best
}
export function analyse(model){
 validate(model);
 const grid=stops.map(i=>at(model,i));
 const shared=grid.filter(x=>x.a.direct&&x.b.direct);
 const worst=shared.reduce((acc,row)=>row.gap>acc.gap+1e-10?row:acc,shared[0]);
 const totalDiff=100*Math.abs(model.a.total-model.b.total)/((model.a.total+model.b.total)/2);
 const midpoint=['a','b'].map(key=>100*model[key].points[5]/model[key].total);
 const endpoints=['a','b'].filter(k=>model[k].points[0]/model[k].total>.02||model[k].points[10]/model[k].total<.98);
 return {grid,worst,shared:shared.length,totalDiff,midpoint,endpoints};
}
const parse=v=>{
 if(v===''||v===undefined)return null;
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))throw Error('Use a decimal point and kΩ readings. Leave missing cells blank.');
 return Number(v)
};
export function parsePaste(text){
 if(typeof text!=='string'||text.length>3000)throw Error('Paste a small table of 3–11 rows.');
 const rows=text.trim().replaceAll('\r','').split('\n').map(l=>l.split(/[,\t;]/).map(s=>s.trim()));
 if(['position','knob'].includes(rows[0]?.[0]?.toLowerCase()))rows.shift();
 const a=stops.map(()=>null),b=stops.map(()=>null),seen=new Set();
 for(const row of rows){
  if(row.length!==3||!/^([0-9]|10)$/.test(row[0]))throw Error('Use three columns per row, position 0–10, A and B.');
  const i=Number(row[0]);
  if(seen.has(i))throw Error('Position '+i+' occurs twice.');
  seen.add(i);a[i]=parse(row[1]);b[i]=parse(row[2])
 }
 if([0,5,10].some(i=>a[i]===null||b[i]===null))throw Error('Include positions 0, 5 and 10 for both controls.');
 return [a,b]
}
export function exportData(m){
 const {grid}=analyse(m);
 const cell=n=>n===null?'':trim(n);
 return ['position,A_input_kOhm,B_input_kOhm,A_total_kOhm,B_total_kOhm,load_kOhm_0_is_open,A_output_percent,B_output_percent,A_dB,B_dB,difference_pp,A_point,B_point,B_knob_for_A,A_knob_for_B',...grid.map(({pos,a,b,gap})=>[pos,m.a.points[pos],m.b.points[pos],m.a.total,m.b.total,m.load,cell(a.gain*100),cell(b.gain*100),cell(a.db),cell(b.db),cell(gap),a.direct?'entered':'interpolated',b.direct?'entered':'interpolated',nearest(m,pos,'a')?.pos??'',nearest(m,pos,'b')?.pos??''].join(','))].join('\r\n')+'\r\n'
}
