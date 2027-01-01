import {compareUnits,examples,names,unitCSV} from './specimens.mjs?v=257';
const node=(tag,text,cls)=>{
 const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;
};
const button=(text,fn)=>{
 const b=node('button',text);b.type='button';b.onclick=fn;return b;
};
const fmt=v=>v==null?'—':(v>=.005?'+':'')+(Math.abs(v)<.005?0:v).toFixed(2);
const unit=hz=>hz>=1000?hz/1000+' kHz':hz+' Hz';
const bar=(r,scale)=>{
 const picture=document.createElementNS('http://www.w3.org/2000/svg','svg');
 picture.setAttribute('aria-hidden','true');picture.setAttribute('viewBox','0 0 202 20');
 const x=v=>101+v*99/scale;
 const line=(a,b,y,z,ink,width)=>{
  const l=document.createElementNS(picture.namespaceURI,'line');
  for(const [k,v] of Object.entries({x1:a,y1:y,x2:b,y2:z,stroke:ink,'stroke-linecap':'round','stroke-width':width}))l.setAttribute(k,v);
  picture.append(l);
 };
 line(2,200,10,10,'#524d43',1);
 if(r.lo!==null)line(x(r.lo),x(r.hi),10,10,['high','low'].includes(r.status)?'#efc37a':r.status==='repeat'?'#e3a8ff':'#79c9ac',6);
 line(101,101,1,19,'#fff6e6',1.5);return picture;
};
function show(data,example){
 const {units,common,flags,warnings,rows}=data;
 const host=node('div',null,'bu-review');
 const heading=node('p',(example?'Synthetic example · ':'Saved sessions · ')+units.length+' units · '+common+' of 11 frequencies shared','br-title');
 const title=flags.length?'All runs sit on the same side of the model beyond the meter limit at '+flags.map(unit).join(', ')+'. Review the fixture at those frequencies.':
  !common?'There are no shared points above 100 Hz. Compare the same frequencies on every run.':
  warnings.length?'Resolve the setup checks before comparing direction across units.':'No shared frequency passed all the checks for a common offset.';
 heading.tabIndex=-1;
 host.append(heading,node('p',title));
 if(example)host.append(node('p','These are generated numbers for practice. Look for opposite offsets at 4 and 6 kHz, a poor repeat at 8 kHz and a missing point at 15 kHz.','br-warn'));
 for(const text of warnings)host.append(node('p',text,'br-warn'));
 const cards=node('div',null,'bu-cards');
 for(const u of units){
  const card=node('div');card.append(node('b',u.letter+' · '+u.name),node('span',u.ref+' · '+(u.meter===null?'Meter limit missing':'±'+u.meter.toFixed(3)+' dB per run')),node('span',u.fixture||'No fixture notes'));
  cards.append(card);
 }
 host.append(cards);
 const scale=Math.max(.5,...rows.filter(r=>r.lo!==null).flatMap(r=>[Math.abs(r.lo),Math.abs(r.hi)]));
 const table=node('table',null,'bu-summary');
 table.append(node('caption','Measured minus model · zero at centre · ±'+scale.toFixed(2)+' dB'));
 const top=table.createTHead().insertRow();
 for(const s of ['Frequency','Units','Range','Meter envelope · dB','Review']){
  const th=node('th',s);th.scope='col';top.append(th);
 }
 const body=table.createTBody();
 for(const r of rows){
  const line=body.insertRow(),th=node('th',unit(r.hz));th.scope='row';line.append(th);line.dataset.state=r.status;
  line.insertCell().textContent=r.count+' / '+units.length;
  line.insertCell().append(bar(r,scale));
  line.insertCell().textContent=r.lo===null?'—':fmt(r.lo)+' to '+fmt(r.hi);
  line.insertCell().textContent=names[r.status];
 }
 host.append(table,node('p','Each session uses its own model at full controls. Both channels are normalised to 100 Hz. Bars span every run, extended by its meter limit. A missing point stays blank. A repeat is flagged when the two runs differ by more than the sum of their limits.'));
 const detail=node('details');detail.append(node('summary','Inspect individual runs'));
 for(const [i,u] of units.entries()){
  const t=node('table');t.append(node('caption',u.letter+' · '+u.name+' · residuals in dB'));
  const h=t.createTHead().insertRow();
  for(const label of ['Frequency','First','Repeat','Change']){
   const item=node('th',label);item.scope='col';h.append(item);
  }
  const tbody=t.createTBody();
  for(const r of rows){
   const v=r.cells[i],row=tbody.insertRow(),label=node('th',unit(r.hz));label.scope='row';row.append(label);
   for(const key of ['a','b','gap'])row.insertCell().textContent=fmt(v?.[key]);
  }
  detail.append(t);
 }
 host.append(detail,node('p','The meter check covers reading error only. A driver or test fixture can bias every unit in the same direction. Confirm independent runs, pickup construction, loading and setup before drawing conclusions. Presets stay unchanged.'));
 return host;
}
export function mountUnits(container,download){
 const input=node('input');input.multiple=true;input.type='file';input.accept='.json,application/json';input.hidden=true;input.dataset.units='';
 const buttons=node('div',null,'br-actions'),status=node('p'),out=node('div');
 status.setAttribute('role','status');status.className='br-feedback';
 let ticket=0,data=null,synthetic=false;
 const load=button('Choose sessions',()=>input.click());
 const sample=button('Try example',()=>{ticket++;apply(examples(),true)});
 const save=button('Export comparison',()=>{if(data)download(unitCSV(data,synthetic),synthetic?'Apparition-Example-Units.csv':'Apparition-Unit-Comparison.csv')});
 const clear=button('Clear comparison',()=>{
  ticket++;data=null;out.replaceChildren();input.value='';status.textContent='Comparison cleared.';
  reset();load.focus();
 });
 const reset=()=>{
  sample.hidden=!!data;save.hidden=clear.hidden=!data;load.textContent=data?'Replace comparison':'Choose sessions';
 };
 function apply(files,example){
  const next=compareUnits(files),view=show(next,example);
  out.replaceChildren(view);data=next;synthetic=example;
  status.textContent=example?'Practice data loaded.':'Compared '+files.length+' sessions. The current sheet has not changed.';
  reset();
  // Closing the example button would otherwise return focus to the document.
  if(example||document.activeElement===load||document.activeElement===input){
   const title=view.querySelector('.br-title');
   title.focus({preventScroll:true});title.scrollIntoView({block:'center',behavior:'instant'});
  }
 }
 input.onchange=async()=>{
  const files=[...input.files];input.value='';if(!files.length)return;
  const rev=++ticket;
  try{
   if(files.length<2||files.length>8)throw Error('Select two to eight session files together.');
   if(files.some(f=>f.size>98304))throw Error('Select only saved pickup sessions up to 96 kB each.');
   status.textContent='Checking the two runs from each unit…';
   const strings=await Promise.all(files.map(async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())));
   if(rev===ticket)apply(strings,false);
  }catch(e){if(rev===ticket)status.textContent=e.message+(data?' Earlier comparison retained.':'')}
 };
 reset();buttons.append(load,sample,save,clear,input);
 container.replaceChildren(node('p','Choose 2–8 session files from separate pickups of the same model. Each needs two source-corrected runs under the same load. Name both runs for the unit, enter meter limits and use matching fixture notes. The files stay in this browser.'),
  buttons,status,out);
}
