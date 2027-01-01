import {stateOf} from './gauge-locks.mjs?v=248';
// The matcher ranks estimated static loads. It cannot predict bend feel or fit.
import {sets,gauges,tension} from './tension.mjs?v=83a&cx=88';

// Search bounds by string, low to high. Every catalogue set is feasible.
// Stay with the catalogue's three wound, three plain construction.
const low=[40,30,22,14,11,9],high=[60,50,38,20,18,14];
const choices=low.map((lo,i)=>gauges.filter(g=>g>=lo&&g<=high[i]));
const weights={
 even:[1,1,1,1,1,1],
 bass:[2,2,2,1,1,1],
 treble:[1,1,1,2,2,2]
};

function optimal(cost,limits,b){
 // Keep the least-cost path ending at each gauge. The last gauge alone
 // determines whether a later string can follow it. Monotone paths only.
 let paths=[{sum:0,last:Infinity,set:[]}];
 for(const [i,options] of choices.entries()){
  const next=[];
  // A kept string can be outside the usual search range, such as a wound G.
  // B is already a complete valid probe for that exact string.
  const locked=limits.fixed[i]!==null;
  for(const gauge of locked?[limits.fixed[i]]:options){
   if(!limits.permitted(gauge,i))continue;
   let best;
   for(const p of paths)if(p.last>gauge&&(!best||p.sum<best.sum))best=p;
   if(!best)continue;
   // Per-string tension depends only on gauge, pitch and scale. Supply
   // valid neighbours to reuse the exact XL model for each candidate.
   const probe=locked?b.gauges:[...high.slice(0,i),gauge,...low.slice(i+1)];
   next.push({sum:best.sum+cost(probe,i),last:gauge,set:[...best.set,gauge]});
  }
  if(!next.length)return null;
  paths=next;
 }
 return paths.reduce((a,b)=>a.sum<=b.sum?a:b).set;
}

export function matchStrings(a,b,priority='even',options={}){
 if(!Object.hasOwn(weights,priority))throw new RangeError('Unknown string priority');
 const w=weights[priority],weight=w.reduce((x,y)=>x+y);
 const load=set=>tension({set,tuning:b.tuning,scale:b.scale});
 const ref=tension({set:a.gauges,tuning:a.tuning,scale:a.scale});
 const change=(lb,i)=>100*(lb/ref.rows[i].lb-1);
 const cost=(lb,i)=>w[i]*change(lb,i)**2;
 function rate(id,values){
  const {rows,total}=load(values),diffs=rows.map((r,i)=>change(r.lb,i));
  const score=Math.sqrt(rows.reduce((sum,r,i)=>sum+cost(r.lb,i),0)/weight);
  const biggest=diffs.reduce((k,d,i)=>Math.abs(d)>Math.abs(diffs[k])?i:k,0);
  return {id,gauges:rows.map(r=>r.gauge),diffs,score,biggest,total:100*(total/ref.total-1)};
 }
 const current=rate('current',b.gauges);
 const limits=stateOf(b,options);
 const packs=sets.filter(s=>s.gauges.every(limits.permitted)).map(s=>rate(s.id,s.gauges)).sort((x,y)=>x.score-y.score);
 const best=optimal((probe,i)=>cost(load(probe).rows[i].lb,i),limits,b);
 return {packs,custom:best&&rate('custom',best),current,limits:limits.summary};
}

// One physical set at B’s scale. Compare every selected tuning with the
// same reference A. Deduplicate B before applying any deliberate weighting.
export function matchRotation(a,b,extra=[],priority='even',favourB=false,options={}){
 if(!Array.isArray(extra)||typeof favourB!=='boolean'||typeof priority!=='string'||!Object.hasOwn(weights,priority))
  throw new RangeError('Choose tunings and a string priority.');
 const ref=tension({set:a.gauges,tuning:a.tuning,scale:a.scale});
 const targets=[...new Set([b.tuning,...extra])];
 const w=weights[priority],weight=w.reduce((x,y)=>x+y);
 const frequency=id=>favourB&&id===b.tuning?2:1;
 const count=targets.length+Number(favourB);
 const load=(set,tuning)=>tension({set,tuning,scale:b.scale});
 const change=(lb,i)=>100*(lb/ref.rows[i].lb-1);
 function rate(id,gauges){
  let sum=0,peak;
  const readings=targets.map(tuning=>{
   const {rows,total}=load(gauges,tuning);
   const diffs=rows.map((r,i)=>change(r.lb,i));
   const squared=diffs.reduce((s,d,i)=>s+w[i]*d*d,0);
   sum+=frequency(tuning)*squared;
   const biggest=diffs.reduce((k,d,i)=>Math.abs(d)>Math.abs(diffs[k])?i:k,0);
   const diff=diffs[biggest];
   if(!peak||Math.abs(diff)>Math.abs(peak.diff))peak={tuning,index:biggest,diff};
   return {tuning,rows,total,diffs,biggest,score:Math.sqrt(squared/weight),totalChange:100*(total/ref.total-1)};
  });
  return {id,gauges:readings[0].rows.map(r=>r.gauge),readings,score:Math.sqrt(sum/(count*weight)),peak};
 }
 const current=rate('current',b.gauges);
 const limits=stateOf(b,options);
 const packs=sets.filter(s=>s.gauges.every(limits.permitted)).map(s=>rate(s.id,s.gauges)).sort((x,y)=>x.score-y.score);
 // Sum the string’s squared errors across the whole rotation BEFORE
 // choosing its gauge. Averaging single-tuning winners loses information.
 const best=optimal((probe,i)=>targets.reduce((sum,tuning)=>{
  const diff=change(load(probe,tuning).rows[i].lb,i);
  return sum+frequency(tuning)*w[i]*diff*diff;
 },0),limits,b);
 return {current,packs,custom:best&&rate('custom',best),limits:limits.summary};
}
