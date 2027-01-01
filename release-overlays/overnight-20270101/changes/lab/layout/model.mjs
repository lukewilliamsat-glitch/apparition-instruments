import {gauges,sets,stringForce,tunings,tension} from '../../workshop/studio/tension.mjs?v=265';
import {bounds} from '../projects/model.mjs';
export const fret=n=>1-2**(-n/12);
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
export function slots(width,spread,sizes,mode){
 const diam=sizes.map(n=>n*.0254);
 const left=(width-spread)/2;
 const gap=(spread-diam.reduce((a,b)=>a+b,0)+(diam[0]+diam.at(-1))/2)/(sizes.length-1);
 if(gap<=0||left<1.5)throw Error('Check the string spacing and the margins at both edges.');
 let y=left;
 return diam.map((d,i)=>{
  const step=i?(mode==='equal'?spread/(sizes.length-1):gap+(diam[i-1]+d)/2):0;
  y+=step;
  return {y,diameter:d,clear:i?step-(d+diam[i-1])/2:y-d/2}
 })
}
export function geometry(input,custom=null){
 for(const [k,[min,max]] of Object.entries(bounds))if(!range(input[k],min,max))throw Error('Check dimensions. Use a scale from 20 to 32 inches per side.');
 const {bass,treble,nut,spread,bridge,neutral,frets,spacing}=input;
 if(!Number.isInteger(frets)||!Number.isInteger(neutral)||neutral>frets)throw Error('Choose a neutral fret within the neck. Zero sets a straight nut.');
 const gaugesUsed=custom||sets.find(s=>s.id===input.set)?.gauges;
 const tuning=tunings.find(t=>t.id===input.tuning);
 if(!tuning||!gaugesUsed||gaugesUsed.length!==6||gaugesUsed.some((v,i)=>!gauges.includes(v)||i&&v>=gaugesUsed[i-1]))throw Error('Choose a supported six-string set.');
 if(!['equal','clear'].includes(spacing))throw Error('Check nut spacing.');
 const slot=slots(nut,spread,gaugesUsed,spacing);
 const lateral=(bridge-spread)/2;
 const lengths=[bass*25.4,treble*25.4];
 const runs=lengths.map(n=>Math.sqrt(n*n-lateral*lateral));
 const origin=Math.max(...runs)*fret(neutral);
 const outside=runs.map((run,i)=>{
  const x=origin-run*fret(neutral),sign=i?1:-1;
  return {a:[x,sign*spread/2],b:[x+run,sign*bridge/2]}
 });
 const at=t=>outside.map(({a,b})=>lerp(a,b,t));
 const lines=Array.from({length:frets+1},(_,n)=>{
  const t=fret(n),ends=at(t);
  return {n,t,ends,dist:lengths.map(v=>v*t),pitch:lengths.map(v=>n?v*(t-fret(n-1)):0)}
 });
 // Equal lateral spacing at the bridge, including when nut slots use equal gaps.
 const paths=slot.map((s,i)=>{
  const u=(s.y-slot[0].y)/spread;
  const a=lerp(...at(0),u),b=lerp(...at(1),i/5);
  const scale=len(a,b)/25.4,note=tuning.notes[i];
  return {...s,a,b,scale,note,gauge:gaugesUsed[i],lb:stringForce(gaugesUsed[i],scale,note)}
 });
 // Straight frets interpolate the outer strings. Measure the interior deviation
 // when a slot is offset from the equal-centre line.
 let error=0;
 for(const {a,b,scale} of paths)for(const {ends:[p,q],t} of lines){
  const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],dif=(a,b)=>[a[0]-b[0],a[1]-b[1]];
  const fraction=cross(dif(p,a),dif(q,p))/cross(dif(b,a),dif(q,p));
  error=Math.max(error,Math.abs(fraction-t)*scale*25.4)
 }
 return {lines,paths,nut,at,error,neutral,overall:Math.max(...at(1).map(p=>p[0])),total:paths.reduce((a,b)=>a+b.lb,0)}
}
export function optimise(input,goal){
 if(goal.length!==6||goal.some(n=>!range(n,1,110)))throw Error('Check all six target tensions.');
 const g=geometry(input);
 // Minimise total squared relative tension error over the available gauges.
 // Single pass over possible gauges for each string, preserving strict order.
 let states=[{last:Infinity,loss:0,pick:[]}];
 for(const [i,p] of g.paths.entries()){
  const next=[];
  for(const gauge of gauges){
   const best=states.filter(s=>s.last>gauge).sort((a,b)=>a.loss-b.loss)[0];
   if(!best)continue;
   const lb=stringForce(gauge,p.scale,p.note);
   next.push({last:gauge,loss:best.loss+((lb-goal[i])/goal[i])**2,pick:[...best.pick,gauge]})
  }
  states=next
 }
 const ranked=states.map(s=>{
  const actual=geometry(input,s.pick);
  const loss=actual.paths.reduce((sum,p,i)=>sum+((p.lb-goal[i])/goal[i])**2,0);
  return {...s,loss,actual}
 }).sort((a,b)=>a.loss-b.loss);
 return ranked[0]
}
export function target(d){
 if(d.goal==='flat')return Array(6).fill(+d.pounds);
 return tension({set:d.sourceSet,tuning:d.sourceTune,scale:+d.sourceScale}).rows.map(r=>r.lb)
}
