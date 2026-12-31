import {parameters,points,blank,fromGuitar,evaluateSheet} from './bench-reference.mjs?v=240';

const fmt=n=>n==null?'—':(n>.005?'+':'')+(Math.abs(n)<.005?0:n).toFixed(2);
const freq=n=>n>=1000?(n/1000)+'k':String(n);
function draw(svg,result){
 const values=[0,...result.curve.map(p=>p.model),...result.rows.flatMap(p=>p.measured===null?[]:[p.measured])];
 const lo=Math.min(-6,...values),hi=Math.max(3,...values),span=hi-lo;
 const unit=[3,6,10,20,40,60,100,150].find(u=>span<=u*5)||200;
 const bottom=Math.floor(lo/unit)*unit,top=Math.ceil(hi/unit)*unit;
 const x=f=>52+612*Math.log(f/100)/Math.log(150),y=v=>18+202*(top-v)/(top-bottom);
 function add(tag,attributes,text){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attributes))el.setAttribute(k,String(v));
  if(text)el.textContent=text;svg.append(el);
 }
 svg.replaceChildren();
 for(let db=bottom;db<=top;db+=unit){
  add('line',{x1:52,x2:664,y1:y(db),y2:y(db),stroke:db?'#e1c99629':'#e1c99669'});
  add('text',{x:44,y:y(db)+5,'text-anchor':'end'},String(db));
 }
 for(const f of [100,500,1000,3000,6000,15000]){
  add('line',{x1:x(f),x2:x(f),y1:18,y2:220,stroke:'#e1c99629'});
  add('text',{x:x(f),y:245,'text-anchor':'middle'},freq(f));
 }
 const d=result.curve.map(({hz,model},i)=>(i?'L':'M')+x(hz).toFixed(2)+' '+y(model).toFixed(2)).join('');
 add('path',{d,fill:'none',stroke:'#efc481','stroke-width':3.3});
 for(const {hz,measured} of result.rows)if(measured!==null)add('circle',{cx:x(hz),cy:y(measured),r:6,fill:'#97d9cd',stroke:'#101914','stroke-width':2});
}
export function mountSheet(box,get){
 let sheet,notice='';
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
 plot.append(model,measured,chart);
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
 const apply=candidate=>{
  evaluateSheet(candidate);sheet=candidate;ticket++;dirty=false;
  title.value=sheet.pickup;caption.textContent='Reference · '+sheet.base.name+(sheet.base.toneCap?' · both controls at 10':' · volume at 10');
  for(const [key,n] of elements){
   n.value=sheet.inputs[key];n.placeholder=key in parameters?String(sheet.base[key]??'—'):'—';
  }
  confirmBox.hidden=true;refresh();
 };
 const change=(candidate,b)=>{
  if(!dirty){apply(candidate);return}
  const keep=button('Keep readings',()=>{confirmBox.hidden=true;b.focus()});
  const replace=button('Replace sheet',()=>{apply(candidate);b.focus()});
  confirmBox.replaceChildren(node('span','Replace the current sheet and its unsaved readings?'),keep,replace);
  confirmBox.hidden=false;keep.focus();
 };
 const reset=button('Use current pickup',()=>{
  try{change(fromGuitar(get()),reset)}catch(e){info.textContent=e.message}
 });
 const clear=button('New blank sheet',()=>change(blank(),clear));
 const load=button('Open file',()=>file.click());
 const save=button('Download sheet',()=>{
  if(!valid)return;
  const blob=new Blob([JSON.stringify(sheet,null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=node('a');a.download='Apparition-Pickup-Sheet.json';a.href=url;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  info.textContent='Download requested. Check your files before closing the page.';
 });
 file.onchange=async()=>{
  const f=file.files[0];file.value='';if(!f)return;
  const n=++ticket;
  try{
   if(f.size>16384)throw Error();
   const candidate=JSON.parse(await f.text());if(n!==ticket)return;
   evaluateSheet(candidate);change(candidate,load);
  }catch{if(n===ticket)info.textContent='Could not open that pickup sheet. Your current readings are unchanged.'}
 };
 function refresh(){
  info.textContent='';valid=false;save.disabled=true;chart.replaceChildren();
  for(const cells of results.values())for(const c of cells)c.textContent='—';
  let data;
  try{data=evaluateSheet(sheet)}catch(e){status.textContent=e.message;measured.hidden=true;return}
  const tone=elements.get('tonePot'),disconnected=data.circuit.toneCap===0;
  tone.disabled=disconnected;
  tone.placeholder=disconnected?'Off':String(sheet.base.tonePot);
  draw(chart,data);valid=true;save.disabled=false;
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
 const link=node('div',null,'br-top');link.append(caption,name);
 box.replaceChildren(introduction,link,actions,confirmBox,info,hint,details,plot,status,explanation,heads,levels,
  node('p','Δ is measured minus model in dB. The error excludes the 100 Hz reference. A winding model with constant inductance cannot capture every pickup loss.'),
  node('p','Readings stay on this page. Use Download sheet above to keep them. Your account and shared tool links exclude this sheet.'));
 box.addEventListener('input',event=>{
  if(event.target===file)return;
  dirty=true;ticket++;confirmBox.hidden=true;
  sheet.pickup=title.value;for(const [key,el] of elements)sheet.inputs[key]=el.value;
  refresh();
 });
 apply(sheet);info.textContent=notice;
}
