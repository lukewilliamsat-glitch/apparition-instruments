import {parameters,points,blank,fromGuitar,evaluateSheet} from './bench-reference.mjs?v=240';

import {readChannels,driveTemplate,sessionFile,readSession,reviewRun} from './pickup-session.mjs?v=247';
import {template,report,repeatSweep} from './sweeps.mjs?v=245';

const fmt=n=>n==null?'—':(n>.005?'+':'')+(Math.abs(n)<.005?0:n).toFixed(2);
const freq=n=>n>=1000?(n/1000)+'k':String(n);
function draw(svg,result,second){
 const values=[0,...(second?.rows.map(r=>r.repeat.measured).filter(x=>x!==null)||[]),...result.curve.map(p=>p.model),...result.rows.flatMap(p=>p.measured===null?[]:[p.measured])];
 const lo=Math.min(-6,...values),hi=Math.max(3,...values),span=hi-lo;
 const unit=[3,6,10,20,40,60,100,150].find(u=>span<=u*5)||200;
 const bottom=Math.floor(lo/unit)*unit,top=Math.ceil(hi/unit)*unit;
 const x=f=>78+586*Math.log(f/100)/Math.log(150),y=v=>18+202*(top-v)/(top-bottom);
 function add(tag,attributes,text){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attributes))el.setAttribute(k,String(v));
  if(text)el.textContent=text;svg.append(el);
 }
 svg.replaceChildren();
 for(let db=bottom;db<=top;db+=unit){
  add('line',{x1:78,x2:664,y1:y(db),y2:y(db),stroke:db?'#e1c99629':'#e1c99669'});
  add('text',{x:57,y:y(db)+5,'text-anchor':'end'},String(db));
 }
 for(const f of [100,500,1000,3000,6000,15000]){
  add('line',{x1:x(f),x2:x(f),y1:18,y2:220,stroke:'#e1c99629'});
  add('text',{x:x(f),y:245,'text-anchor':'middle'},freq(f));
 }
 const d=result.curve.map(({hz,model},i)=>(i?'L':'M')+x(hz).toFixed(2)+' '+y(model).toFixed(2)).join('');
 add('path',{d,fill:'none',stroke:'#efc481','stroke-width':3.3});
 for(const {hz,measured} of result.rows)if(measured!==null)add('circle',{cx:x(hz),cy:y(measured),r:6,fill:'#97d9cd',stroke:'#101914','stroke-width':2});
 if(second)for(const {hz,repeat} of second.rows)if(repeat.measured!==null){
  const px=x(hz),py=y(repeat.measured);
  add('path',{d:'M'+px+' '+(py-10)+'l10 10 -10 10 -10 -10Z',stroke:'#dcb3ff','stroke-width':3,fill:'none','data-repeat':hz});
 }
}
export function mountSheet(box,get){
 let sheet,notice='',repeat=null,mode='sheet',trace=null,repeatTrace=null;
 try{sheet=fromGuitar(get())}catch{
  sheet=blank();notice='Showing a generic reference. Choose a single full pickup on the Guitar tab and select “Use current pickup” to bring it here.';
 }
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el};
 const label=(text,extra)=>node('label',text,extra);
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 const elements=new Map(),results=new Map();
 const status=node('p',null,'br-summary'),caption=node('p',null,'br-caption');
 status.setAttribute('role','status');
 const details=node('div',null,'br-fields'),plot=node('div',null,'br-plot'),levels=node('div',null,'br-grid');
 const model=node('span','Model · dB relative to 100 Hz','br-model'),measured=node('span','Measured · dB','br-dot');
 const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
 chart.setAttribute('viewBox','0 0 708 258');chart.setAttribute('aria-hidden','true');
 const diamonds=node('span','Repeat · dB','br-repeat-key');
 diamonds.hidden=true;
 plot.append(model,measured,diamonds,chart);
 const name=label('Pickup or reference name'),title=node('input');
 title.type='text';title.autocomplete='off';title.maxLength=72;title.placeholder='Optional';name.append(title);
 const field=(key,text,unit)=>{
  const wrap=label(text),n=node('input');
  n.type='text';n.inputMode='decimal';n.autocomplete='off';n.maxLength=16;
  n.dataset.reading=key;n.setAttribute('aria-label',text+' · '+unit);
  const control=node('span');control.append(n,node('small',unit));wrap.append(control);
  elements.set(String(key),n);return wrap;
 };
 for(const [k,[text,unit]] of Object.entries(parameters))details.append(field(k,text,unit));
 for(const hz of points){
  const row=node('div',null,'br-row'),m=node('div'),o=node('div'),d=node('div');
  const line=field(hz,hz+' Hz','mV');
  row.append(line,m,o,d);levels.append(row);results.set(hz,[m,o,d]);
 }
 const file=node('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
 const actions=node('div',null,'br-actions'),info=node('p',null,'br-feedback');
 info.setAttribute('role','status');
 const confirmBox=node('div',null,'br-actions');confirmBox.hidden=true;
 let valid=false,dirty=false,ticket=0;
 const apply=(candidate,edited=false,extra={})=>{
  evaluateSheet(candidate);sheet=candidate;ticket++;dirty=edited;repeat=extra.repeat??null;
  trace=extra.trace??null;repeatTrace=extra.repeatTrace??null;
  if(!edited){accuracy.value=extra.accuracy||'';fixture.value=extra.fixture||''}
  provenance.textContent='';
  title.value=sheet.pickup;caption.textContent='Reference · '+sheet.base.name+(sheet.base.toneCap?' · both controls at 10':' · volume at 10');
  for(const [key,n] of elements){
   n.value=sheet.inputs[key];n.placeholder=key in parameters?String(sheet.base[key]??'—'):'—';
  }
  confirmBox.hidden=true;refresh();
 };
 const change=(candidate,b,sweep=false,extra={})=>{
  if(!dirty&&!repeat&&!fixture.value&&!trace&&!accuracy.value&&(!sweep||!points.some(f=>sheet.inputs[f].trim()))){apply(candidate,sweep,extra);return}
  const keep=button('Keep readings',()=>{confirmBox.hidden=true;b.focus()});
  const replace=button(sweep?'Replace sweep':'Replace sheet',()=>{apply(candidate,sweep,extra);if(sweep)feedback.textContent=trace?'Source correction applied. Download a session to keep both channels.':'Output levels replaced. Missing frequencies remain blank.';b.focus()});
  confirmBox.replaceChildren(node('span',sweep?'Replace all output levels? Circuit values stay the same. Any repeat will be removed.':'Replace the current sheet and its unsaved readings?'),keep,replace);
  confirmBox.hidden=false;jump(keep);
 };
 const reset=button('Use current pickup',()=>{
  try{change(fromGuitar(get()),reset)}catch(e){info.textContent=e.message}
 });
 const clear=button('New blank sheet',()=>change(blank(),clear));
 function choose(kind){
  mode=kind;ticket++;confirmBox.hidden=true;
  file.accept=kind==='csv'?'.csv,.tsv,text/csv,text/tab-separated-values':'.json,application/json';
  file.click();
 }
 const load=button('Open file',()=>choose('sheet'));
 const save=button('Download sheet',()=>{
  if(!valid)return;
  download(JSON.stringify(sheet,null,2)+'\n','Apparition-Pickup-Sheet.json','application/json');
 });
 function download(content,filename,type='text/csv;charset=utf-8'){
  const blob=new Blob([content],{type});
  const url=URL.createObjectURL(blob),a=node('a');a.download=filename;a.href=url;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  info.textContent='Download requested. Check your files before closing the page.';
 }
 const tools=node('details',null,'br-tools'),buttons=node('div',null,'br-actions');
 const guide=node('summary','Sweep files & repeat measurements');
 const importButton=button('Import CSV',()=>choose('csv'));
 const compareButton=button('Load repeat',()=>choose('repeat'));
 const exportButton=button('Export results',()=>download(report(sheet,repeat),'Apparition-Response.csv'));
 const dismiss=button('Remove repeat',()=>{ticket++;repeat=repeatTrace=null;refresh();compareButton.focus()});
 const repeatInfo=node('div',null,'br-repeat');
 // The graph is several screen heights below the file picker on a phone.
 function jump(target){
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start',behavior:'instant'});
 }
 plot.tabIndex=-1;plot.setAttribute('role','region');plot.setAttribute('aria-label','Pickup response relative to 100 Hz');
 const view=button('View graph ↓',()=>jump(plot));
 const back=node('div',null,'br-actions');
 back.append(button('Back to files ↑',()=>{tools.open=true;jump(guide)}));
 repeatInfo.hidden=true;dismiss.hidden=true;
 const feedback=node('p',null,'br-file-note');feedback.setAttribute('role','status');
 buttons.append(button('CSV template',()=>download(template(),'Apparition-Sweep.csv')),importButton,compareButton,exportButton,dismiss,view);
 tools.append(guide,node('p','Enter constant-source levels in the template. Keep 100 Hz and at least one other frequency. Leave unknown values blank. Import replaces the output levels and clears any repeat.'),
  buttons,node('p','For a second run, save each sheet as JSON. Open one, then load the other as a repeat using the same circuit. Export results includes both runs. Download sheet keeps the first run only.'),
  feedback);
 const lab=node('details',null,'br-session');
 const labBar=node('div',null,'br-actions'),fields=node('div',null,'br-fields');
 const sourceNote=node('p',null,'br-source'),provenance=node('p',null,'br-source-note');
 const fixture=node('input'),accuracy=node('input');
 const entry=(prompt,input,max,hint)=>{
  const wrap=label(prompt);
  input.type='text';input.maxLength=max;input.autocomplete='off';input.placeholder=hint;
  wrap.append(input);fields.append(wrap);
 };
 entry('Fixture notes',fixture,160,'Optional · driver, load, setup');
 entry('Meter limit · ±% of reading',accuracy,10,'Optional · e.g. 1');
 accuracy.inputMode='decimal';
 const check=node('div',null,'br-quality'),receipt=node('details',null,'br-receipt');
 check.setAttribute('role','status');provenance.setAttribute('role','status');
 const current=()=>({sheet,repeat,trace,repeatTrace,accuracy:accuracy.value,fixture:fixture.value});
 const bundle=button('Download session',()=>{
  try{download(sessionFile(current()),'Apparition-Pickup-Session.json','application/json')}
  catch(e){provenance.textContent=e.message}
 });
 const fromDrive=button('Source template',()=>download(driveTemplate(),'Apparition-Source-Sweep.csv'));
 labBar.append(fromDrive,bundle);
 lab.append(node('summary','Source correction & measurement checks'),
  node('p','If the drive level varies, measure the equivalent source voltage at each frequency. Choose Source template below, then Import CSV in Sweep files. The bench scales each output by the source at 100 Hz divided by the source at that point.'),
  labBar,node('p','Download session keeps both runs, source readings, settings and notes. Use Open file to return. A single sheet contains the corrected output only.'),
  fields,provenance,check,receipt);
 function drawReceipt(){
  receipt.hidden=!trace&&!repeatTrace;
  receipt.replaceChildren();
  if(receipt.hidden)return;
  receipt.append(node('summary','Recorded and corrected levels in mV'));
  for(const [label,channel,run] of [['First',trace,sheet],['Repeat',repeatTrace,repeat]]){
   if(!channel)continue;
   const grid=node('table'),head=grid.createTHead().insertRow(),body=grid.createTBody();
   grid.createCaption().textContent=label+' run';
   for(const v of ['Hz','Output','Source','Adjusted'])head.append(node('th',v));
   for(const [hz,out,ref] of channel){
    const row=body.insertRow(),h=node('th',String(hz));h.scope='row';row.append(h);
    for(const value of [out,ref,run.inputs[hz]])row.insertCell().textContent=String(value);
   }
   receipt.append(grid);
  }
 }
 function assessment(pair){
  drawReceipt();
  sourceNote.hidden=!trace&&!repeatTrace;
  sourceNote.textContent=(trace?'First run corrected for source level. ':'')+(repeatTrace?'Repeat corrected for source level. ':'')+'See measurement checks for the raw levels.';
  if(repeat&&!pair){check.textContent='Resolve the repeat mismatch or remove it before saving the session.';return}
  try{
   const result=reviewRun(current()),{count,missing,assumed,limit,exceeds,largest}=result;
   const part=repeat?'Between runs':'First run vs model';
   const title=node('p',part+' · '+count+' of '+(points.length-1)+' frequencies above 100 Hz','br-title');
   check.replaceChildren(title);bundle.disabled=false;
   if(missing.length)check.append(node('p','Missing '+(repeat?'from one or both runs':'from this run')+' · '+missing.map(freq).join(', ')+' Hz.'));
   if(assumed.length)check.append(node('p','Assumed values · '+assumed.join(', ').toLowerCase()+'.'));
   if(!count)return;
   if(limit===null)check.append(node('p','Largest difference at '+freq(largest)+' Hz. Enter the meter’s reading limit to see which differences exceed it.'));
   else{
    const meter=limit<.01?limit.toPrecision(2):limit.toFixed(2);
    check.append(node('p','Worst-case reading allowance · ±'+meter+' dB. '+(exceeds.length?'Above it at '+exceeds.map(freq).join(', ')+' Hz.':'All compared points fall within this allowance.'),'br-result'));
    check.append(node('p','This uses opposite errors on the measured level and 100 Hz reference for each channel and run. It excludes noise, fixture changes and model uncertainty. It cannot establish calibration.'));
   }
  }catch(e){check.textContent=e.message}
 }
 const table=node('details',null,'br-report');
 function showRepeat(){
  repeatInfo.hidden=table.hidden=diamonds.hidden=dismiss.hidden=!repeat;
  if(!repeat)return null;
  let pair;
  try{pair=repeatSweep(sheet,repeat)}catch(e){
   repeatInfo.textContent=e.message+' Remove the repeat to export this sheet alone.';
   table.hidden=diamonds.hidden=true;exportButton.disabled=true;return null;
  }
  const summary=node('p',pair.shared+' shared '+(pair.shared===1?'frequency':'frequencies')+' above 100 Hz · '+pair.missing+' unmatched. Only matched levels count towards these errors.');
  const stats=node('div',null,'br-stats');
  for(const [label,v] of [['First vs model',pair.firstRms],['Repeat vs model',pair.nextRms],['Between runs',pair.gapRms]]){
   const col=node('div');col.append(node('span',label),node('strong',v.toFixed(2)+' dB'));stats.append(col);
  }
  const name=repeat.pickup.trim()||repeat.base.name;
  repeatInfo.replaceChildren(node('p','Repeat · '+name,'br-title'),summary,stats,
   node('p','RMS differences after setting each run to 0 dB at 100 Hz. Largest change '+fmt(pair.largest.gap)+' dB at '+pair.largest.hz+' Hz. The raw 100 Hz level changed by '+fmt(pair.levelShift)+' dB.'));
  if(pair.identityWarning)repeatInfo.append(node('p','Check the pickup and test fixture. The names differ or a name is missing.','br-warn'));
  const grid=node('table'),head=grid.createTHead().insertRow(),body=grid.createTBody();
  grid.setAttribute('aria-label','Repeat readings in decibels relative to 100 Hz');
  for(const value of ['Hz','First','Repeat','Change'])head.append(node('th',value));
  for(const r of pair.rows){
   const tr=body.insertRow(),th=node('th',String(r.hz));th.scope='row';tr.append(th);
   for(const v of [r.first.measured,r.repeat.measured,r.gap])tr.insertCell().textContent=fmt(v);
  }
  const open=table.open;
  table.replaceChildren(node('summary','Repeat readings in dB'),grid,node('p','Change is repeat minus first. A dash means at least one required reading is missing.'));
  table.open=open;
  return pair;
 }
 file.onchange=async()=>{
  const f=file.files[0];file.value='';if(!f)return;
  const n=++ticket,kind=mode;
  try{
   if(f.size>(kind==='csv'?16384:32768))throw Error(kind==='csv'?'Choose a file smaller than 16 KB.':'Choose a file smaller than 32 KB.');
   const raw=await f.text();if(n!==ticket)return;
   if(kind==='csv'){
    const packet=readChannels(raw,sheet);change(packet.sheet,importButton,true,packet);
    if(confirmBox.hidden)feedback.textContent=trace?'Source correction applied. Download a session to keep both channels.':'Output levels imported. Missing frequencies remain blank.';
    return;
   }
   let packet;
   try{packet=readSession(raw)}catch{throw Error('Choose a valid Apparition pickup sheet or session.')}
   const candidate=packet.sheet;
   if(kind==='repeat'){
    if(packet.repeat)throw Error('This file has two runs. Use Open file to restore both, or choose a single repeat.');
    repeatSweep(sheet,candidate);repeat=candidate;repeatTrace=packet.trace;refresh();
    feedback.textContent=packet.fixture||packet.accuracy?'Repeat loaded. Check its fixture separately. The first run’s meter limit applies to both runs.':'Repeat loaded. See the comparison below the graph.';
   }else change(candidate,load,false,packet);
  }catch(e){
   if(n!==ticket)return;
   if(kind==='sheet')info.textContent='Could not open that pickup sheet or session. Your current readings are unchanged.';
   else feedback.textContent=e.message+' Your current readings are unchanged.';
  }
 };
 function refresh(){
  info.textContent=feedback.textContent='';valid=false;save.disabled=bundle.disabled=true;chart.replaceChildren();
  sourceNote.hidden=receipt.hidden=true;check.textContent='Check the circuit and readings before continuing.';
  view.hidden=back.hidden=table.hidden=diamonds.hidden=repeatInfo.hidden=true;
  dismiss.hidden=!repeat;
  exportButton.disabled=compareButton.disabled=importButton.disabled=true;
  for(const cells of results.values())for(const c of cells)c.textContent='—';
  let data;
  try{data=evaluateSheet(sheet)}catch(e){status.textContent=e.message;measured.hidden=true;return}
  const tone=elements.get('tonePot'),disconnected=data.circuit.toneCap===0;
  tone.disabled=disconnected;
  tone.placeholder=disconnected?'Off':String(sheet.base.tonePot);
  importButton.disabled=false;exportButton.disabled=compareButton.disabled=!data.count;
  const pair=showRepeat();assessment(pair);draw(chart,data,pair);valid=true;save.disabled=false;
  view.hidden=back.hidden=!data.count;
  for(const {hz,model,measured,difference} of data.rows){
   const [m,o,d]=results.get(hz);m.textContent=fmt(model);o.textContent=fmt(measured);d.textContent=fmt(difference);
  }
  measured.hidden=!data.rows.some(r=>r.measured!==null);
  const coverage=data.used.length+' entered circuit values · '+data.assumed.length+' assumed. ';
  status.textContent=coverage+(disconnected?'The tone branch is disconnected. ':'')+(data.count?data.count+(data.count===1?' comparison':' comparisons')+' · RMS error '+data.rms.toFixed(2)+' dB. Largest difference '+fmt(data.largest.difference)+' dB at '+freq(data.largest.hz)+' Hz.':
   data.needsBaseline?'Enter the 100 Hz level to compare readings.':'Enter 100 Hz and another level to compare the sweep.');
 }
 actions.append(reset,clear,save,load,file);
 const introduction=node('p','Compare a single passive pickup at full volume and tone. Your A/B settings stay separate. To start again after changing guitars, choose “Use current pickup”.');
 const hint=node('p','Grey values are assumptions. Enter known values to replace them here. DC resistance alone cannot tell you inductance. Give the LCR test frequency with any inductance reading. Set the tone capacitor to 0 to remove the tone branch.');
 const explanation=node('p','Use output levels in mV from a sweep with constant equivalent source voltage and the same load. The 100 Hz reading sets 0 dB. A normal pluck or an uncorrected driver-coil sweep cannot provide this reference.');
 const heads=node('div',null,'br-head');heads.append(node('span','Output'),node('span','Model'),node('span','Read'),node('span','Δ dB'));
 const units=node('details',null,'br-session br-units'),unitPanel=node('div');
 units.append(node('summary','Compare several pickup units'),unitPanel);
 // Selecting files for the independent review must not dirty, cancel or replace this sheet.
 unitPanel.addEventListener('input',e=>e.stopPropagation());
 let mounted=false,loading=false,tries=0;
 async function loadReview(){
  if(mounted||loading||!units.open)return;
  loading=true;unitPanel.textContent='Opening comparison…';
  try{
   const {mountUnits}=await import('./specimen-review.mjs?v=257'+(tries?'&retry='+tries:''));
   mountUnits(unitPanel,download);mounted=true;
  }catch{
   tries++;unitPanel.replaceChildren(node('p','Comparison could not load. Your sheet is unchanged.'),button('Try again',loadReview));
  }finally{loading=false}
 }
 units.ontoggle=loadReview;
 const link=node('div',null,'br-top');link.append(caption,name);
 box.replaceChildren(introduction,link,actions,tools,confirmBox,info,sourceNote,lab,units,hint,details,plot,status,repeatInfo,table,back,explanation,heads,levels,
  node('p','Δ is measured minus model in dB. The error excludes the 100 Hz reference. A winding model with constant inductance cannot capture every pickup loss.'),
  node('p','Readings stay on this page. Use Download sheet above to keep them. Your account and shared tool links exclude this sheet.'));
 box.addEventListener('input',event=>{
  if(event.target===file)return;
  dirty=true;ticket++;confirmBox.hidden=true;
  if(event.target===fixture||event.target===accuracy){refresh();return}
  if(trace&&points.includes(Number(event.target.dataset.reading))){
   trace=null;
   provenance.textContent='A manual level edit removed the source record for the first run. Its meter allowance now covers one channel. Reimport the original CSV to restore both.';
  }
  sheet.pickup=title.value;for(const [key,el] of elements)sheet.inputs[key]=el.value;
  refresh();if(provenance.textContent)info.textContent=provenance.textContent;
 });
 apply(sheet);info.textContent=notice;
}
