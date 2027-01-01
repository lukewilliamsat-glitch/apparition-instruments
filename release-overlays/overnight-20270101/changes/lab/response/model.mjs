
import {check,encode,decode,preset,curve,partRange,limits,frequency} from '../../circuit-forge/iv/model.mjs';
import {profiles} from '../../circuit-forge/iv/profiles.mjs';
const bands=['r','l','c','cable','volPot','tonePot','cap'];
export const errors={r:5,l:10,c:10,cable:5,volPot:10,tonePot:10,cap:5};
const range=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function verify(s,key,pct,sign){
 if(!range(pct,0,30))throw Error('Use 0 to 30% for every tolerance.');
 if(!s[key]||profiles[s.id].active&&['r','l','c'].includes(key))return s[key];
 const value=+(s[key]*(1+pct*sign/100)).toFixed(Object.hasOwn(partRange,key)?3:4);
 const [min,max]=partRange[key]||limits[key];
 if(!range(value,min,max))throw Error('Reduce the '+key+' tolerance to stay inside the supported range.');
 return value
}
export function simulate(s,tolerance=errors){
 check(s);
 for(const k of bands){verify(s,k,tolerance[k],-1);verify(s,k,tolerance[k],1)}
 let seed=3817206;
 const uniform=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 // Stratified uniform sampling in each dimension. Shuffle independently.
 const size=101;
 const draws=bands.map(k=>{
  const values=Array.from({length:size},(_,i)=>verify(s,k,tolerance[k],2*(i+uniform())/size-1));
  for(let i=size-1;i>0;i--){const j=Math.floor(uniform()*(i+1));[values[i],values[j]]=[values[j],values[i]]}
  return values
 });
 const runs=Array.from({length:size},(_,i)=>{
  const setup={...s};bands.forEach((k,j)=>setup[k]=draws[j][i]);
  return curve(setup)
 });
 const nominal=curve(s);
 const columns=nominal.map((_,i)=>runs.map(line=>line[i]).sort((a,b)=>a-b));
 return {nominal,lo:columns.map(l=>l[5]),hi:columns.map(l=>l[95]),median:columns.map(l=>l[50]),size}
}
export function cable(length,pf,extra){
 if(!range(length,0,100)||!range(pf,0,1000)||!range(extra,0,3000)||length*pf+extra>3000)throw Error('Keep total cable capacitance at or below 3000 pF.');
 return +(length*pf+extra).toFixed(4)
}
export function curveFile(src){
 if(typeof src!=='string'||src.length>350000)throw Error('Choose a CSV smaller than 350 kB.');
 const rows=src.replace(/^\uFEFF/,'').trim().split(/\r\n?|\n/).filter(r=>r.trim());
 if(!rows.length||rows.length>10001)throw Error('Use 3–10,000 readings.');
 const sep=rows[0].includes('\t')?'\t':rows[0].includes(';')?';':',';
 const split=r=>r.split(sep).map(v=>v.trim().replace(/^"(.*)"$/,'$1').trim());
 const head=split(rows[0]);
 if(head.length===2&&/^(frequency[ _]*(\(hz\)|hz)?|hz)$/i.test(head[0])&&/^(level[ _]*)?(\(db\)|db)$/i.test(head[1]))rows.shift();
 if(rows.length<3||rows.length>10000)throw Error('Use 3–10,000 frequency and level pairs.');
 let previous=0;
 return rows.map((row,i)=>{
  const cells=split(row);
  if(cells.length!==2||!cells.every(c=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(c)))throw Error('Expected Hz,dB at reading '+(i+1)+'.');
  const [hz,db]=cells.map(Number);
  if(!range(hz,20,20000)||!range(db,-180,80)||hz<=previous)throw Error('Use increasing frequencies from 20–20,000 Hz and −180 to +80 dB. Check reading '+(i+1)+'.');
  previous=hz;return {hz,db}
 })
}
export function overlay(rows,model,match){
 if(!rows?.length)return null;
 const first=rows[0].hz,last=rows.at(-1).hz;
 let j=1;
 const trace=model.map((_,i)=>{
  const hz=frequency(i);
  if(hz<first||hz>last)return null;
  while(j<rows.length-1&&rows[j].hz<hz)j++;
  const a=rows[j-1],b=rows[j];
  return a.db+(b.db-a.db)*Math.log(hz/a.hz)/Math.log(b.hz/a.hz)
 });
 const samples=trace.map((n,i)=>n===null?null:n-model[i]).filter(n=>n!==null);
 if(samples.length<3)throw Error('Choose a sweep that spans more of the graph.');
 const offset=match?samples.reduce((v,n)=>v+n,0)/samples.length:0;
 const rmse=Math.sqrt(samples.reduce((v,n)=>v+(n-offset)**2,0)/samples.length);
 return {trace:trace.map(n=>n===null?null:n-offset),offset,rmse,count:samples.length}
}
export function heightRecord(d){
 const result={};
 for(const key of ['bass','treble','level']){
  const v=d[key];
  if(v===''||v===null)result[key]=null;
  else{
   const n=Number(v);
   if(!range(n,...(key==='level'?[-140,0]:[0,50])))throw Error('Check pickup gaps and recorded level.');
   result[key]=n
  }
 }
 return result
}
export function isShelf(rows){
 return Array.isArray(rows)&&rows.length<=30&&new Set(rows.map(r=>r?.id)).size===rows.length&&rows.every(r=>{
  if(typeof r?.id!=='string'||!/^[0-9a-f-]{36}$/.test(r.id)||typeof r.name!=='string'||r.name.length>60||!r.name.trim()||!decode(r.rig))return false;
  for(const h of [r.a,r.b]){
   if(!h||typeof h!=='object')return false;
   try{const valid=heightRecord(h);if(Object.keys(valid).some(k=>valid[k]!==h[k]))return false}catch{return false}
  }
  return true
 })
}
export function fixture(){
 const a=preset('winterB'),b={...a,cable:880};
 return {a,b,tuning:'standard',side:1}
}
export function snapshot(name,pair,notes){
 const rig=encode(pair);
 return {id:crypto.randomUUID(),name:name.trim(),rig,a:heightRecord(notes.a),b:heightRecord(notes.b)}
}
