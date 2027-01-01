
import {compatibility,quote} from '../upgrade-model.mjs';
import {check,bleeds,decode,encode} from '../../circuit-forge/iv/model.mjs';
import {profiles} from '../../circuit-forge/iv/profiles.mjs';
export const counts={lp:[2,2,2],st:[1,2,1],pr:[1,1,1],te:[1,1,1],other:[1,1,1]};
export const dimensions={length:'Thread needed',hole:'Mounting hole',depth:'Cavity depth',width:'Body space'};
export const shaft={any:'Either',short:'Short',long:'Long'};
export const tapers={audio:'Audio / log',linear:'Linear',any:'Either'};
export const sizes={any:'Either',mini:'Mini',standard:'Standard'};
export const aim={harness:'Full set of controls',pots:'Replace pots',tone:'Change tone caps',bleed:'Volume clarity'};
const enumeration=(list,v)=>typeof v==='string'&&Object.hasOwn(list,v);
const count=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const metric=s=>typeof s==='string'&&(s===''||/^\d{1,3}(\.\d{1,3})?$/.test(s)&&Number(s)>0);
export function validate(d){
 if(!enumeration(counts,d.family)||!enumeration(aim,d.scope)||!enumeration(shaft,d.shaft)||!enumeration(tapers,d.taper)||!enumeration(sizes,d.body)||!Object.keys(dimensions).every(k=>metric(d[k])))throw Error('Check body type and pot measurements. Enter positive dimensions in mm.');
 if(!count(d.volumes,1,3)||!count(d.tones,0,3)||!count(d.caps,0,d.tones))throw Error('Choose up to one tone capacitor per tone control.');
 return d
}
export function defaults(family='other'){
 const [volumes,tones,caps]=counts[family];
 return {family,scope:'harness',volumes,tones,caps,shaft:'any',taper:'audio',body:'any',length:'',hole:'',depth:'',width:''}
}
export function needs(s,d){
 check(s);validate(d);
 const items=[];
 if(['harness','pots'].includes(d.scope)){
  items.push({role:'volume',label:'Volume',kind:'pot',value:s.volPot,n:d.volumes});
  if(d.tones)items.push({role:'tone',label:'Tone',kind:'pot',value:s.tonePot,n:d.tones})
 }
 if(s.cap&&d.caps&&['harness','tone'].includes(d.scope))items.push({role:'capacitor',label:'Tone capacitor',kind:'cap',value:s.cap,n:d.caps});
 if(s.bleed!=='none'&&['harness','bleed'].includes(d.scope))items.push({role:'network',label:'Treble bleed',kind:'bleed',value:s.bleed,n:d.volumes});
 return items
}
export const describe=item=>item.kind==='pot'?item.value+' kΩ':item.kind==='cap'?item.value+' nF':bleeds[item.value];
function rig(d,pot,cap){
 const fields=Object.fromEntries(Object.keys(dimensions).map(k=>[k,d[k]]));
 return {source:'passive',pot,cap,shaft:d.shaft,taper:d.taper,...fields}
}
function compare(p,item,d,s){
 const c=compatibility(p,rig(d,item.kind==='pot'?item.value:s.volPot,s.cap));
 const issues=[...c.issues];
 if(p.kind==='pot'&&d.body!=='any'&&String(p.type||'').toLowerCase()!==d.body)issues.push('Body type differs or is unknown');
 if(!Number.isSafeInteger(p.price)||p.price<=0)issues.push('Unpriced');
 if(!Number.isSafeInteger(p.stock)||item.n>p.stock)issues.push('Quantity unavailable');
 return {p,issues,checks:c.checks,ok:issues.length===0}
}
export function plan(s,d,rows,picks={}){
 const active=profiles[s.id].active;
 const items=needs(s,d).map(item=>{
  const options=active?[]:rows.filter(p=>p.kind===item.kind&&p.value===item.value).map(p=>compare(p,item,d,s))
   .sort((a,b)=>Number(b.ok)-Number(a.ok)||a.p.price-b.p.price||a.p.id.localeCompare(b.p.id));
  const selected=options.find(o=>o.ok&&o.p.id===picks[item.role]);
  return {...item,options,selected}
 });
 const check=[],lines=[];
 let sub=0;
 if(active)check.push('Active system. Confirm the harness and control values with the pickup manufacturer. Automatic matching is off.');
 if(!items.length)check.push('This circuit has no components for that scope. Check the tone controls and bleed selection.');
 for(const item of items){
  if(!item.selected){if(!active)check.push(item.label+' · '+(item.options.some(o=>o.ok)?'choose a listing':'no exact available match'));continue}
  const {p}=item.selected;
  let line=lines.find(l=>l.id===p.id);
  if(!line){line={id:p.id,quantity:0};lines.push(line)}
  line.quantity+=item.n;sub+=item.n*p.price;
  if(line.quantity>p.stock)check.push('Combined quantity unavailable for '+p.sku)
 }
 if(!Number.isSafeInteger(sub))throw Error('Check catalogue prices.');
 let transfer=null;
 if(!check.length){
  const pots=[...new Set(items.filter(i=>i.kind==='pot').map(i=>i.value))];
  const cap=items.find(i=>i.kind==='cap')?.value||22;
  if(pots.length>1)check.push('The upgrade builder accepts one pot value per package. Export the mixed list, or transfer one group at a time.');
  else if(![25,250,300,500,1000].includes(pots[0]||500)||![10,15,22,33,47,68,100].includes(cap))check.push('Custom targets are available as an export only.');
  else{
   const targets=rig(d,pots[0]||500,cap);
   const estimate=quote(rows,lines,targets);
   transfer={targets,lines,estimate}
  }
 }
 return {active,items,lines,check,sub,transfer}
}
export const stagingKey='apparition.build.pending.1';
export function handoff(pair,d,picks,rows,token,now){
 const s=pair.side?pair.b:pair.a;
 const {transfer}=plan(s,d,rows,picks);
 if(!transfer)throw Error('Complete the checks before opening the upgrade builder.');
 return {token,now,rig:encode(pair),d,picks,estimate:transfer.estimate}
}
export function receive(value,token,rows,now){
 const p=JSON.parse(value),pair=decode(p.rig);
 if(!pair||!token||!/^[a-f0-9-]{36}$/.test(token)||p.token!==token||!Number.isSafeInteger(p.now)||now<p.now||now-p.now>600000)throw Error('The plan has expired. Return to the parts planner and review the listings.');
 const {transfer}=plan(pair.side?pair.b:pair.a,p.d,rows,p.picks);
 if(!transfer||JSON.stringify(transfer.estimate)!==JSON.stringify(p.estimate))throw Error('Listings changed. Review the parts, quantities and prices in the planner.');
 return transfer
}
