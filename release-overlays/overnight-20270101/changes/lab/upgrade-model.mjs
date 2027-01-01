import {fit} from '../workshop/studio/fit.mjs?cx=88';
const id=k=>typeof k==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(k);
const count=n=>Number.isInteger(n)&&n>0&&n<=99;
const validRows=rows=>Array.isArray(rows)&&rows.length<=50&&new Set(rows.map(x=>x.id)).size===rows.length&&rows.every(x=>id(x.id)&&count(x.quantity));
export function validShelf(d){
 return Array.isArray(d.wishes)&&d.wishes.length<=300&&d.wishes.every(id)&&Array.isArray(d.baskets)&&d.baskets.length<=30&&d.baskets.every(b=>
  id(b.id)&&typeof b.title==='string'&&b.title.trim()&&b.title.length<=90&&['package','basket'].includes(b.kind)&&validRows(b.items)&&b.items.length);
}
export function compatibility(p,rig){
 const issues=[],checks=[];
 if(p.kind==='pot'){
  if(!p.value)issues.push('Missing resistance');
  else if(p.value!==+rig.pot)issues.push('Resistance differs from your target');
  if(rig.shaft!=='any'&&!(new RegExp('^'+(rig.shaft==='short'?'short':'long')+'( shaft)?$','i')).test(p.shaft))issues.push('Shaft length does not match or is unspecified');
  if(rig.taper!=='any'&&!(rig.taper==='audio'?/audio|log/i:/linear/i).test(p.taper))issues.push('Check the taper');
  const f=fit(p.record,rig);
  if(f.note)(f.blocked?issues:checks).push(f.note);
  checks.push('Confirm taper, spline count, knob fit and space for hardware.');
 }else if(p.kind==='cap'){
  if(!p.value||p.value!==+rig.cap)issues.push('Capacitance differs from your target or is missing');
  checks.push('Verify body size, lead spacing and clearance.');
 }else{
  if(!p.value)issues.push('Network values not confirmed');
  if(rig.source==='active')issues.push('Confirm with the active circuit maker before adding a bleed');
  checks.push('Check volume wiring and taper. Fit across input and wiper only where specified.');
 }
 return {ok:!issues.length,issues,checks};
}
export function quote(rows,lines,rig){
 if(!validRows(lines)||!lines.length)throw Error('Choose parts for your package.');
 const resolved=lines.map(x=>{
  const p=rows.find(y=>y.id===x.id);
  if(!p||!compatibility(p,rig).ok)throw Error('Check each part against the current targets.');
  if(!Number.isSafeInteger(p.price)||p.price<1||!Number.isInteger(p.stock)||x.quantity>p.stock)throw Error('A selected quantity or price is unavailable.');
  return {id:p.id,quantity:x.quantity,price:p.price,sku:p.sku,name:p.name,signature:JSON.stringify([p.kind,p.value,p.shaft,p.type,p.taper,p.record.physicalSpecs,p.record.technicalSpecs,p.specs])};
 });
 return {resolved,total:resolved.reduce((v,x)=>v+x.price*x.quantity,0)};
}
export function merged(items,lines,rows,makeId){
 const result=structuredClone(items);
 for(const line of lines){
  const present=result.find(x=>x.product==='component'&&x.sku===line.id);
  if(present)present.quantity+=line.quantity;
  else result.push({id:makeId(),product:'component',sku:line.id,quantity:line.quantity});
 }
 if(!validRows(result))throw Error('The basket has too many items or an invalid quantity.');
 for(const sku of new Set(result.filter(x=>x.product==='component').map(x=>x.sku))){
  const row=rows.find(x=>x.id===sku),n=result.filter(x=>x.product==='component'&&x.sku===sku).reduce((v,x)=>v+x.quantity,0);
  if(!row||!Number.isInteger(row.stock)||row.stock<n||!Number.isSafeInteger(row.price)||row.price<1||n>99)throw Error('Review availability for the combined quantities before changing the basket.');
 }
 return result;
}
