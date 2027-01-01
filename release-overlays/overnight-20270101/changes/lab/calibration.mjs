import {compareUnits,unitCSV,names} from '../workshop/studio/specimens.mjs';
import {driveTemplate} from '../workshop/studio/pickup-session.mjs';
import {esc,download,btn,actions,$,tell,select} from './ui.mjs';
import {check,preset} from '../circuit-forge/iv/model.mjs';
import {profiles} from '../circuit-forge/iv/profiles.mjs';
export function evaluate(files){
 const group=compareUnits(files);
 const repeats=group.rows.filter(x=>x.status==='repeat').length,missing=group.rows.filter(x=>x.status==='missing').length;
 const eligible=!group.warnings.length&&!repeats&&!missing;
 return {group,eligible,repeats,missing};
}
export function transfer(result,i,profile){
 if(!result?.eligible||!result.group.units[i]||profiles[profile]?.active)throw Error('Choose a passive pickup and review all setup and repeat warnings first.');
 const c=result.group.units[i].inputs;
 try{return check({...preset(profile),r:c.pickupR,l:c.pickupL,c:c.pickupC,volPot:c.volumePot,tonePot:c.tonePot,cap:c.toneCap,cable:c.cableC,amp:c.loadR})}
 catch{throw Error('The measured values exceed the study ranges or precision. No values were changed.')}
}
export function mount(host,apply){
 let data,ticket=0;
 host.innerHTML=`<details class="box"><summary>Bench calibration · compare repeated measurements</summary><p>Load two to eight different units of the same pickup. Use paired JSON sessions from Studio, each with two raw output and source sweeps. These local files stay in this page.</p>
 <div class="actions">${btn('template','Blank two-channel CSV')}<a href="/workshop/studio/#bench-tests">Open Studio</a></div>
 <label class="rule">Paired sessions<input name="sessions" type="file" accept=".json,application/json" multiple></label><div id="lab-readings"></div></details>`;
 const target=$('#lab-readings',host);
 $('input',host).onchange=async e=>{
  const n=++ticket;data=null;target.replaceChildren();
  try{
   const files=[...e.target.files];if(!files.length)return;
   if(files.length<2||files.length>8||files.some(f=>f.size>128*1024))throw Error('Choose two to eight paired files up to 128 KB each.');
   const content=await Promise.all(files.map(f=>f.text()));if(n!==ticket)return;
   data=evaluate(content);const {group,eligible,missing,repeats}=data;
   target.innerHTML=`<p class="${eligible?'mint':'note'}">${group.units.length} units · ${missing} incomplete frequencies · ${repeats} repeat conflicts. ${eligible?'Ready for manual bench review.':'Resolve these checks before transferring.'}</p>
   ${group.warnings.map(w=>`<p>${esc(w)}</p>`).join('')}
   <p>Responses relative to 100 Hz. Meter-only residual envelope across units. It excludes fixture and geometry uncertainty.</p>
   <table><thead><tr><th>Hz</th><th>Δ dB</th><th>Assessment</th></tr></thead><tbody>${group.rows.map(r=>`<tr><td>${r.hz}</td><td>${r.lo==null?'—':r.lo.toFixed(2)+' to '+r.hi.toFixed(2)}</td><td>${names[r.status]}</td></tr>`).join('')}</tbody></table>
   ${btn('download','Export residuals')}${eligible?`<div class="fields">${select('unit','Unit',Object.fromEntries(group.units.map((u,i)=>[i,u.name])))}${btn('transfer','Copy readings to B')}</div>
   <p>Confirm B represents the same pickup. Transfer uses the measured R, L, C and load with full controls, the default coil mode, modern wiring and no bleed. Presets stay unchanged. Listening links include circuit values only.</p>`:''}`
  }catch(e){if(n===ticket)target.textContent=e.message}
 };
 actions(host,{template(){download('Apparition-sweep.csv',driveTemplate(),'text/csv')},download(){download('Apparition-residuals.csv',unitCSV(data.group,false),'text/csv')},
 transfer(){apply(data,+$('[name=unit]',host).value);tell('Measured unit copied to B. Check the reference and settings.')}});
}
