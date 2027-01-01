import {profiles,modeList,caption} from './profiles.mjs';
import {audioTaper,magnitudeDB,bleedAdmittance} from '../../electronics/response/engine.mjs?build=sentinel77a-c1';
import {labels} from '../../workshop/tunings.mjs?cx=88';
const add=([a,b],[c,d])=>[a+c,b+d],mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
const inv=([a,b])=>[a/(a*a+b*b),-b/(a*a+b*b)];
const cap=(w,n)=>[0,w*n*1e-12];
export const frequency=i=>20*10**(i/100);
export const pots=[25,50,100,250,300,500,1000],caps=[0,10,15,22,33,47,68,100],bleeds={none:'None',prs:'180 pF',cap:'1 nF',duncan:'1 nF ∥ 150 kΩ'};
export const limits={r:[0.1,40],l:[0.05,20],c:[0,800],coupling:[0,0.95],cable:[0,3000],amp:[0.05,10],volume:[0,10],tone:[0,10]};
function need(ok){if(!ok)throw Error('Invalid pickup study.')}
export function preset(id){
 need(Object.hasOwn(profiles,id));
 const p=profiles[id],pot=p.active?25:p.twin?500:250;
 return {id,mode:modeList(p)[0],volume:10,tone:10,volPot:pot,tonePot:pot,cap:p.active?100:p.twin?22:47,bleed:'none',wire:'modern',
  cable:500,amp:1,r:p.r,l:p.l,c:p.c,coupling:p.twin?0.2:0};
}
export function changeProfile(s,id){
 const next=preset(id),before=profiles[s.id],after=profiles[id];
 if(before.kind===after.kind)return {...s,id,mode:s.mode,r:next.r,l:next.l,c:next.c};
 return {...next,volume:s.volume,tone:s.tone,cable:s.cable,amp:s.amp};
}
// Measured component inputs are kΩ and nF, down to one ohm or one pF.
export const partRange=Object.freeze({volPot:[10,2000],tonePot:[10,2000],cap:[1,220]});
export function partAllowed(k,v){
 const range=Object.hasOwn(partRange,k)&&partRange[k];
 return !!range&&Number.isFinite(v)&&(k==='cap'&&v===0||v>=range[0]&&v<=range[1]&&Number(v.toFixed(3))===v);
}
export const customParts=s=>!pots.includes(s.volPot)||!pots.includes(s.tonePot)||!caps.includes(s.cap);
export function check(s){
 need(s&&Object.hasOwn(profiles,s.id)&&typeof s.id==='string');
 const p=profiles[s.id];
 need(modeList(p).includes(s.mode)&&Object.keys(partRange).every(k=>partAllowed(k,s[k])));
 need(['modern','50s','60s'].includes(s.wire)&&Object.hasOwn(bleeds,s.bleed)&&typeof s.bleed==='string');
 for(const [key,[min,max]] of Object.entries(limits)){
  const n=s[key];
  need(Number.isFinite(n)&&n>=((key==='l'&&p.active)?0:min)&&n<=max&&+n.toFixed(4)===n);
 }
 need(p.twin||s.coupling===0);
 need(!p.active||(s.r===10&&!s.c&&!s.l&&s.wire==='modern'&&s.bleed==='none'));
 return s;
}
const keys=Object.keys(preset('generic'));
export function encode({a,b,side,tuning}){
 need((side===0||side===1)&&typeof tuning==='string'&&Object.hasOwn(labels,tuning));
 const prefix=customParts(a)||customParts(b)?'#pickups2/':'#pickups1/';
 return prefix+[side,tuning,...[a,b].map(s=>{check(s);return keys.map(k=>s[k]).join(',')})].join('/');
}
export function decode(hash){
 try{
  need(typeof hash==='string'&&hash.length<420&&/^#pickups[12]\/[01]\/[-a-zA-Z0-9.,/]+$/.test(hash));
  const [,side,tuning,left,right]=hash.split('/');
  const read=x=>{const row=x.split(',');return check(Object.fromEntries(keys.map((k,i)=>[k,['id','mode','wire','bleed'].includes(k)?row[i]:Number(row[i])])));};
  const pair={side:+side,tuning,a:read(left),b:read(right)};
  return encode(pair)===hash?pair:null;
 }catch{return null}
}
export function example(id='winterB'){
 const a=preset(id),b={...a};
 if(profiles[id].twin)b.mode='parallel';
 else if(profiles[id].active)b.volPot=b.tonePot=500;
 else b.cable=1000;
 return {a,b,side:1,tuning:'standard'};
}
export function branch(i,pos){
 const p=i.pickups.find(x=>x.position===pos);
 need(p&&!i.switching?.length&&(!p.modification||p.modification==='full'));
 const selected=role=>i.controls.filter(c=>c.role===role&&c.assignments.includes(pos));
 const [v]=selected('volume'),[t]=selected('tone');
 need(selected('volume').length===1&&selected('tone').length<=1);
 return check({...preset(p.assumption),volPot:v.pot,volume:v.position,bleed:v.bleed,tonePot:t?.pot||v.pot,
 tone:t?.position??10,cap:t?Math.round(+t.capacitor*1000):0,wire:i.wiring,cable:i.load.cableC,amp:i.load.loadR});
}
// Two identical coupled coils, each with half the induced EMF. The measured
// full-series L already includes mutual inductance. A grounded series link
// shorts one of the windings. Eliminate it with a short-circuit reduction.
// Distributed winding C is an approximate terminal capacitance in each mode.
export function equivalent(s,w){
 const r=s.r*1000,l=s.l,c=s.c;
 if(['series','single','buffer'].includes(s.mode))return {z:[r,w*l],e:[1,0],c};
 if(s.mode==='parallel')return {z:[r/4,w*l/4],e:[0.5,0],c:4*c};
 const coil=l/(2*(1+s.coupling)),m=w*s.coupling*coil;
 const z=[r/2,w*coil],y=inv(z);
 return {z:add(z,mul([m*m,0],y)),e:add([.5,0],mul([0,-.5*m],y)),c:2*c};
}
export const dc=s=>profiles[s.id].active?null:s.r/(s.mode==='parallel'?4:s.mode.startsWith('split')?2:1);
function solve(s,f,second=null){
 if(s.volume===0)return [0,0];
 const w=2*Math.PI*f,x=audioTaper(s.volume),rv=s.volPot*1000;
 let {z,e,c}=equivalent(s,w);
 // Two passive Thevenin sources in parallel on one shared harness.
 // Combine source currents, then apply the shared terminal load exactly once.
 if(second){
  const other=equivalent(second,w),y=inv(z),y2=inv(other.z);
  z=inv(add(y,y2));e=mul(z,add(mul(y,e),mul(y2,other.e)));c+=other.c;
 }
 const tone=s.cap?inv([s.tonePot*1000*audioTaper(s.tone),-1/(w*s.cap*1e-9)]):[0,0];
 const modern=s.wire!=='50s';
 const load=add([1/(s.amp*1e6)+1/(rv*x),0],cap(w,s.cable));
 const low=inv(modern?load:add(load,tone));
 const bleed=bleedAdmittance(s.bleed==='none'?'none':s.bleed==='duncan'?'parallel':'capacitor',f,s.bleed==='prs'?180e-12:1e-9,150000);
 const high=s.volume===10?[0,0]:inv(add([1/(rv*(1-x)),0],bleed));
 const divider=inv(add(low,high));
 const admittance=add(add(divider,cap(w,c)),modern?tone:[0,0]);
 return mul(e,mul(mul(low,divider),inv(add([1,0],mul(z,admittance)))));
}
export function response(s,f){
 check(s);need(Number.isFinite(f)&&f>=20&&f<=20000);return solve(s,f);
}
export function curve(s){
 check(s);
 return Array.from({length:301},(_,k)=>magnitudeDB(solve(s,frequency(k))));
}
export function compare(pair){
 const curves=[curve(pair.a),curve(pair.b)];
 const labels=[caption(pair.a),caption(pair.b)];
 const identical=curves[0].every((v,k)=>Math.abs(v-curves[1][k])<.01);
 const muted=curves.map(c=>c.every(v=>v<=-100));
 const hint=muted.some(Boolean)?'A volume is at zero. The corresponding output is silent.':identical?
 'These modelled responses coincide. Pickup construction and preamp voicing may still differ.':
 'One source voltage for both paths. Listen for changes in level and treble. The curves model electrical loading, not the exact recorded sound of a pickup.';
 return {curves,labels,topic:'Signal Forge IV',hint,identical,muted};
}


export function bothOnHarness(s,second){
 check(s);check(second);
 need(!profiles[s.id].active&&!profiles[second.id].active);
 return Array.from({length:301},(_,k)=>magnitudeDB(solve(s,frequency(k),second)));
}
