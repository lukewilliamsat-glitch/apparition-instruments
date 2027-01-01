import {validBook} from '../service-model.mjs';

export const families={
 lp:['Les Paul / SG · two volumes','Identify the neck and bridge pairs. Check how the middle selector position behaves with one volume down. Independent and linked volumes behave differently.'],
 st:['Strat style · blade switch','Trace every switch position and note which pickup each tone control affects. Check the blade and control shafts clear the pickguard.'],
 te:['Tele style · control plate','Photograph the plate orientation. Check switch depth, control spacing and clearance from conductive shielding with the plate seated.'],
 pr:['PRS style · shared controls','Identify the selector type and any push-pull switches. Record the unsplit and split settings separately. Verify the harness for the precise model year.'],
 other:['Other / custom','Record each pickup, selector position and switch mode. Trace shared connections before moving a wire.']
};
export const tasks={
 bleed:{title:'Treble bleed',part:'volume control',ref:'treble-bleeds',step:'Identify the volume input and the wiper used for the output on your diagram. A conventional treble bleed bridges these nodes. It does not run from the signal to ground.',fit:'Check the chosen network clears the casing, the grounded terminal and the cavity cover. Account for any existing network.',finish:'Compare the same phrase at 10, 7 and 4. Listen for a smooth volume sweep and the expected change in brightness, then check that zero still mutes as designed.'},
 cap:{title:'Tone capacitor',part:'tone control',ref:'how-a-guitar-tone-control-works',step:'Match both connection points to the circuit drawing. The tone branch and its return path must agree with your chosen wiring. Keep the leads clear of neighbouring terminals.',fit:'Check the marked value and units. For example, 0.022 µF equals 22 nF. Verify lead reach and insulation without forcing a sharp bend at the body.',finish:'Use the same pickup and volume level. Sweep the assigned tone control from fully open to rolled off. Confirm other controls still behave as intended.'},
 pot:{title:'Potentiometer',part:'control shaft',ref:'will-a-replacement-guitar-pot-fit',step:'Identify both track ends and the wiper from the part drawing. Verify which way resistance changes before transferring the original circuit connections.',fit:'Compare the bushing, thread length, body depth, shaft type and knob fit. Allow for washers, shields and wires with the cover in place.',finish:'Check rotation, knob clearance and direction. Listen for jumps, dead spots or intermittent contact through the entire travel.'},
 harness:{title:'Wiring harness',part:'complete loom',ref:'les-paul-installation',step:'Label each pickup lead, return and switch connection against the harness maker’s drawing. Work through one control group at a time and keep any shield separate from switched signal conductors.',fit:'Compare hole centres, plate orientation, control depth, jack type and lead reach. Confirm the actual selector arrangement before choosing a diagram.',finish:'Repeat every selector and split position. Check which knob affects each pickup alone and together. Record unexpected interactions before closing the job.'},
 jack:{title:'Output jack',part:'output socket',ref:'output-jack-faults',step:'Identify tip and sleeve on the actual socket with the maker’s drawing and an unplugged cable. A switching jack may have extra contacts. Trace each connection instead of guessing by shape.',fit:'Check the thread, washer stack, contact travel and clearance to the cavity wall. Confirm that the plug can seat fully without twisting the wiring.',finish:'Listen at low level while gently moving the plug. Confirm a stable output, secure mounting and no intermittent dropouts.'},
 active:{title:'Active system',part:'powered electronics',ref:'pickup-conductors',step:'Use only the exact manufacturer diagram for the pickup, preamp, battery switching and returns. Check connector orientation against the keyed housing. Stop if the system or pinout is uncertain.',fit:'Confirm specified control values, battery space, connector keying and output jack switching. Do not assume a passive loom or bridge ground is suitable.',finish:'Follow the manufacturer’s power-up sequence. Listen at low level, check switching and follow its battery isolation instructions after the test.'}
};
export const kinds=Object.fromEntries(Object.entries(tasks).map(([k,v])=>[k,v.title]));
export const layouts=Object.fromEntries(Object.entries(families).map(([k,v])=>[k,v[0]]));
export const labels=['Baseline','Dry fit','Connections','Final checks'];
export const metrics={none:['No reading','',0],res:['Resistance','kΩ',10000],cap:['Capacitance','nF',100000],gap:['Pickup gap','mm',35]};
export function stages(kind,family){
 const t=tasks[kind],powered=kind==='active';
 return [
  ['Document the original',[families[family][1],'Photograph the connections and note the original behaviour. Unplug the guitar, disconnect battery power and keep the amplifier closed.']],
  ['Check the fit',[t.fit,'Confirm the exact part drawing and a reversible fit. Stop if cutting, drilling or an uncertain modification would be needed.']],
  ['Trace the circuit',[t.step,powered?'Verify every supply lead and connector against the maker’s instructions before applying power.':'Compare the finished work with the drawing. Inspect for stray strands and bridges. Check intended connections with all power disconnected.']],
  ['Test before signing off',['Check for pinched wires and loose hardware. Secure the assembly and covers. Return tools and meter leads to the bench before reconnecting.',t.finish]]
 ];
}
const known=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
const date=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
const line=(s,n)=>typeof s==='string'&&s.length<=n;
const id=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
export function guide(kind,family){
 if(!known(tasks,kind)||!known(families,family))throw Error('Choose a job and a layout.');
 return '/lab/aftercare/?job='+kind+'&layout='+family;
}
export function readGuide(query){
 const p=new URLSearchParams(query);
 if(!p.size)return {};
 if([...p.keys()].some(k=>!['job','layout'].includes(k)||p.getAll(k).length!==1)||!known(tasks,p.get('job'))||p.has('layout')&&!known(families,p.get('layout')))return {error:true};
 return {kind:p.get('job'),family:p.get('layout')||'other'};
}
export const job=(id,kind,family,title,day)=>({id,kind,family,title:title.trim(),day,checks:Array(8).fill(false),notes:'',metric:'none',before:null,after:null,held:false,closed:null});
export function validRecord(x){
 return !!x&&known(tasks,x.kind)&&known(families,x.family)&&id(x.id)&&date(x.day)&&line(x.title,90)&&x.title.trim()!==''&&
  Array.isArray(x.checks)&&x.checks.length===8&&x.checks.every(a=>typeof a==='boolean')&&
  typeof x.held==='boolean'&&line(x.notes,420)&&known(metrics,x.metric)&&[x.before,x.after].every(v=>v===null||x.metric!=='none'&&Number.isFinite(v)&&v>=0&&v<=metrics[x.metric][2])&&
  (x.closed===null||date(x.closed)&&x.day<=x.closed&&x.checks.every(Boolean)&&!x.held);
}
export const validJobs=rows=>Array.isArray(rows)&&rows.length<=40&&rows.every(validRecord)&&new Set(rows.map(x=>x.id)).size===rows.length;
export const progress=x=>x.checks.filter(Boolean).length;
export const status=x=>x.closed?'Complete':x.held?'On hold':progress(x)===8?'Ready to finish':'In progress';
export function finish(x,day){
 const next={...x,closed:day};
 if(x.closed||!day||!validRecord(next))throw Error('Resolve the hold and tick all eight checks before finishing.');
 return next;
}
export function measure(x){
 const [name,unit]=metrics[x.metric],fmt=v=>v===null?'—':v+' '+unit;
 if(x.metric==='none'||x.before===null&&x.after===null)return '';
 const d=x.before===null||x.after===null?null:+(x.after-x.before).toFixed(5);
 return name+' · before '+fmt(x.before)+' · after '+fmt(x.after)+(d===null?'':' · change '+(d>0?'+':'')+d+' '+unit);
}
export function summary(x,include=false){
 return [kinds[x.kind]+' · '+layouts[x.family],'8 checks recorded',measure(x),include?x.notes:''].filter(Boolean).join('\n');
}
export function recordVisit(rows,x,guitar,cost,include=false,planId=null){
 if(!validRecord(x)||!x.closed||!validBook(rows)||!Number.isSafeInteger(cost)||cost<0||cost>100000000)throw Error('Check the completed job and actual cost.');
 const id='job-'+x.id;
 if(rows.some(g=>g.events.some(e=>e.id===id)))throw Error('This job already has a service entry in this book.');
 const target=rows.find(g=>g.id===guitar);
 if(!target)throw Error('Choose an existing guitar.');
 if(planId&&target.plans.filter(m=>m.id===planId&&!m.done).length!==1)throw Error('Select an outstanding estimate on this guitar.');
 const e={id,date:x.closed,kind:x.kind==='jack'?'repair':'mod',notes:summary(x,include),tuning:'',cost,mm:{}};
 const next=rows.map(g=>g.id===guitar?{...g,plans:g.plans.map(m=>m.id===planId?{...m,done:true}:m),events:[e,...g.events].sort((a,b)=>b.date.localeCompare(a.date))}:g);
 if(!validBook(next))throw Error('Check the job notes and space in the service book.');
 return next;
}
