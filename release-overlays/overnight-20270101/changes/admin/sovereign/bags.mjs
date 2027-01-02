import {restoreBatch,calculate} from '../../grimoire/batch-model.mjs';
import {assess} from '../../verified/measurement.mjs';
// Batch matcher uses millionths. Certificates use whole pF and Ω.
export function bags(file,meta){
 const source=restoreBatch(file);
 const {unit,spec,ideal,limit,size}=source, {profile,category}=meta;
 if(size!==2||profile.length!==2||!['cap','pot'].includes(category))throw Error('Choose a saved pair worksheet and a two-piece inspection.');
 const factor=({pF:1,nF:1000,'µF':1000000,'Ω':1,'kΩ':1000})[unit];
 if(unit.endsWith('Ω')!==(category==='pot'))throw Error('The worksheet has the wrong electrical unit.');
 const tol=Math.round(+spec*100),max=Math.round(+limit*100);
 if(tol<1||tol>2500||max>2000)throw Error('Worksheet limits must fit the inspection range.');
 const nominal=Number(ideal)*factor;
 if(profile.some(r=>Math.abs(r.nominal-nominal)>1e-7))throw Error('Worksheet and inspection nominal values differ.');
 const calculated=calculate(source);
 const groups=calculated.groups.map(({members},index)=>{
  const samples=members.map(r=>r.n*BigInt(factor));
  if(samples.some(n=>n%1000000n!==0n))return null;
  const readings=samples.map((n,i)=>({...profile[i],value:Number(n/1000000n),tol}));
  const result=assess(readings,max);
  if(!result.pass||!max&&readings[0].value!==readings[1].value)return null;
  return {values:readings.map(r=>r.value/1000),labels:members.map(m=>m.label),index:index+1}
 }).filter(Boolean);
 if(!groups.length)throw Error('No qualifying pairs with whole pF or Ω readings.');
 return {groups,omitted:calculated.total-groups.length*2,tol:tol/100,limit:max/100}
}
export const picker=`<details><summary>Bring in a measured pair</summary>
 <p>Open a JSON file saved in the <a href="/luthier-hub/matching-guitar-pots-and-capacitors/#batch-match" target="_blank" rel="noopener">batch matcher ↗</a>. Only same-value pairs with exact whole Ω or pF readings are offered. Keep track of which bags you have used.</p>
 <div class="fields"><label>Saved batch<input type="file" accept=".json,application/json" name="worksheet"></label>
 <label>Matching bags<select name="bagSet" disabled><option>Choose a file</option></select></label></div>
 <p role="status" data-bags></p><button type="button" data-do="copyBags" disabled>Use pair readings</button></details>`;
const imported=new WeakMap();
export async function readBags(el,meta){
 const form=el.form,file=el.files[0],choices=form.elements.bagSet,button=form.querySelector('[data-do=copyBags]'),status=form.querySelector('[data-bags]');
 choices.disabled=button.disabled=true;choices.replaceChildren();imported.delete(form);status.textContent='';
 if(!file)return;
 try{
  if(file.size>160000)throw Error('Choose a batch file under 160 kB.');
  const data=bags(await file.text(),meta);
  if(!form.isConnected||el.files[0]!==file)return;
  for(const [i,r] of data.groups.entries())choices.add(new Option(r.index+' · '+r.labels.join(' / ')+' · '+r.values.join(' and '),String(i)));
  imported.set(form,data);choices.disabled=button.disabled=false;
  status.textContent=data.groups.length+' pairs available · '+data.omitted+' readings excluded. Check both physical bags. Sample data must never be certified.'
 }catch(e){if(form.isConnected&&el.files[0]===file)status.textContent=e instanceof SyntaxError?'Choose a saved batch file.':e.message}
}
export function applyBags(form,meta){
 const data=imported.get(form),r=data?.groups[Number(form.elements.bagSet.value)];
 if(!r||!confirm('Replace both readings and limits with the values for '+r.labels.join(' and ')+'? Recheck them against the meter.'))return;
 for(const [index,slot] of meta.profile.entries()){
  form.elements['tol'+slot.key].value=data.tol;
  form.elements['value'+slot.key].value=r.values[index]
 }
 form.elements.pair.value=data.limit;
 form.elements.trace.value=r.labels.join(' + ')+' / ';
 for(const key of ['confirmed','functionTest','inspected'])form.elements[key].checked=false;
 form.elements.trace.focus()
}
