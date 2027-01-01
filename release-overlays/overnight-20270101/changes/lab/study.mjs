import {curve,frequency,bothOnHarness,bleeds,partRange} from '../circuit-forge/iv/model.mjs';
import {profiles} from '../circuit-forge/iv/profiles.mjs';
export const db=(line,hz)=>line[Math.round(Math.log10(hz/20)*100)];
export const tilt=line=>db(line,3200)-db(line,320);
export const goals={clear:'More bite',soft:'Rounder top end',retain:'Retain clarity at low volume'};
export function suggest(s,goal){
 if(profiles[s.id].active||!s.volume)return [];
 const ref=goal==='retain'?{...s,volume:5}:s;
 const starting=tilt(curve(ref));
 const next=[];
 const test=(patch,label)=>{
  const state={...ref,...patch},change=tilt(curve(state))-starting;
  if((goal==='soft'?-change:change)>.05)next.push({state,change,label});
 };
 if(goal==='retain'){
  for(const [key,title] of Object.entries(bleeds))if(key!=='none')test({bleed:key},title+' at volume 5');
 }else{
  for(const pot of [250,500,1000])test({volPot:pot},pot+' kΩ volume pot');
  for(const cap of [10,15,22,33,47])test({cap},cap+' nF tone cap');
 }
 return next.sort((a,b)=>Math.abs(Math.abs(a.change)-2)-Math.abs(Math.abs(b.change)-2));
}
export function study(a,b,pot,cap,extra){
 if(![pot,cap].every(n=>Number.isFinite(n)&&n>=0&&n<=30))throw Error('Tolerance must be between 0 and 30%.');
 const before=curve(a),after=curve(b),runs=[after];
 const vary=(key,sign,pct)=>{
  if(key==='cap'&&!b.cap)return 0;
  const [min,max]=partRange[key],n=+(b[key]*(1+sign*pct/100)).toFixed(3);
  if(n<min||n>max)throw Error('Tolerance extends beyond the supported range. Reduce the percentage.');
  return n;
 };
 for(let i=0;i<8;i++)runs.push(curve({...b,volPot:vary('volPot',i&1?1:-1,pot),tonePot:vary('tonePot',i&2?1:-1,pot),cap:vary('cap',i&4?1:-1,cap)}));
 const range=fn=>after.map((_,k)=>fn(...runs.map(line=>line[k])));
 const combined=extra&&!profiles[b.id].active&&!profiles[extra.id].active?bothOnHarness(b,extra):null;
 return {before,after,low:range(Math.min),high:range(Math.max),combined};
}
export function plot({before,after,low,high,combined}){
 const all=[...before,...high,...(combined||[])],top=Math.max(10,Math.ceil(Math.max(...all)/10)*10);
 const bottom=-50,x=i=>54+1.88*i,y=d=>16+222*(top-Math.max(bottom,d))/(top-bottom);
 const points=line=>line.map((v,i)=>x(i).toFixed(1)+','+y(v).toFixed(1));
 const path=(line,c,d='')=>`<polyline fill="none" points="${points(line).join(' ')}" stroke="${c}" stroke-width="3" stroke-dasharray="${d}"/>`;
 return `<figure class="plot"><svg viewBox="0 0 650 277" role="img" aria-label="Electrical response from 20 hertz to 20 kilohertz, clipped below minus 50 decibels. Values in table below.">
 <g font-family="monospace" font-size="16" fill="#e3dfd5">
 ${Array.from({length:(top-bottom)/10+1},(_,i)=>top-i*10).map(d=>`<path d="M54 ${y(d)}h564" stroke="${d?'#303932':'#657168'}"/><text x="44" y="${y(d)+5}" text-anchor="end">${d}</text>`).join('')}
 ${['20 Hz','200','2k','20k'].map((l,i)=>`<path d="M${x(i*100)} 16v222" stroke="#39463b"/><text x="${x(i*100)}" y="264" text-anchor="middle">${l}</text>`).join('')}</g>
 <polygon points="${points(high).concat(points(low).reverse()).join(' ')}" fill="#eac27b" opacity=".24"/>
 ${combined?path(combined,'#e6b3f2','3 5'):''}${path(after,'#f0c785')}${path(before,'#9de6d6','10 5')}</svg></figure>`;
}
export function csv(s){
 return ['Hz,A_dB,B_dB,B_corner_low_dB,B_corner_high_dB'+(s.combined?',parallel_dB':''),...s.before.map((_,i)=>[frequency(i),s.before[i],s.after[i],s.low[i],s.high[i],...(s.combined?[s.combined[i]]:[])].map(n=>n.toFixed(6)).join(','))].join('\r\n');
}
