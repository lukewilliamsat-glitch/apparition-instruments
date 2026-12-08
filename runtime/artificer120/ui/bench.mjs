import {publicBackendConfig as config} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
import {factors,matchSets,scaled} from './matching.mjs?build=artificer120';
const sections=['Overview','Measurement Bench','Component Register','Precision Matching','Quality Control','Allocation','Certificates & Labels'];
const qc={pass:'Pass',outside:'Outside specified tolerance',quarantined:'Quarantined',retest:'Retest required',rejected:'Rejected',exception:'Accepted by documented exception'};
const units={capacitors:['pF','nF','µF'],potentiometers:['Ω','kΩ','MΩ']};
const short=id=>id.slice(0,8).toUpperCase();
const amount=(input)=>Number(input).toLocaleString('en-GB',{maximumFractionDigits:6});
const percent=(actual,nominal)=>amount((Number(actual)-Number(nominal))*100/Number(nominal))+'%';
const printDate=value=>new Date(value).toLocaleDateString('en-GB',{timeZone:'Europe/London'});
const slug=section=>section.toLowerCase().replaceAll(' ','-').replace('-&-','-and-');

export function mountAdminWorkspace({document,auth}){
 const root=document.querySelector('#artificer');
 if(!root)return;
 const window=document.defaultView,stop=new AbortController();
 const node=(tag,text,attrs={})=>Object.assign(document.createElement(tag),{textContent:text??''},attrs);
 const status=node('p','Loading workshop records…',{className:'screen',role:'status'});
 const nav=node('nav'),content=node('div'),title=node('h1','ARTIFICER',{className:'screen'});
 root.replaceChildren(title,nav,status,content);
 const button=(label,action)=>{const b=node('button',label,{type:'button'});b.onclick=event=>void action(event).catch(report);return b;};
 const field=(label,control)=>{const wrapper=node('label',label);if(['INPUT','SELECT','TEXTAREA'].includes(control.tagName))control.setAttribute('aria-label',label);wrapper.append(control);return wrapper;};
 const select=(choices)=>{const s=node('select');for(const [value,label] of choices)s.append(node('option',label,{value}));return s;};
 const input=(value='',attrs={})=>node('input','',{value,...attrs});
 const form=(label,fields,action)=>{
  const f=node('form');f.append(...fields,node('button',label,{type:'submit'}));
  f.onsubmit=event=>{event.preventDefault();if(!busy)void action().catch(report);};return f;
 };
 const report=error=>{if(!stop.signal.aborted)status.textContent=error.message||'The workshop request could not be completed.';};
 let catalogue=[],snapshot={sessions:[],units:[],sets:[]},section=sections.find(s=>slug(s)===window.location.hash.slice(1))??sections[0];
 const params=new URLSearchParams(window.location.search);
 let component=params.get('component')??'',batch=params.get('batch')??'',quality='',sessionId='',certificate=null,busy=false,matchSize=2,threshold='2',recommendation=[],selection=new Set();
 const retry=new Map();
 async function call(action,data={}){
  const signal=AbortSignal.any([stop.signal,AbortSignal.timeout(15000)]);
  const token=await auth.accessToken({signal,bounded:true});
  const response=await window.fetch(config.url+'/rest/v1/rpc/artificer120_admin',{method:'POST',signal,
   credentials:'omit',cache:'no-store',redirect:'error',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({p_action:action,p_data:data})});
  if(!response.ok){
   const value=await boundedJSON(new Response(response.body,{headers:response.headers}),4096,{signal}).catch(()=>null);
   const message=value?.message;
   throw Error(response.status===401||response.status===403?'Admin workshop access is required.':
    typeof message==='string'&&message.length<180&&!message.includes('relation')?message:'Workshop request unavailable. Retry the same action to check its outcome.');
  }
  return boundedJSON(response,300000,{signal});
 }
 async function write(action,data){
  if(busy)return null;
  busy=true;
  const fingerprint=JSON.stringify([action,data]);
  const request=retry.get(fingerprint)??window.crypto.randomUUID();
  retry.set(fingerprint,request);
  try{
   const value=await call(action,{...data,request});
   retry.delete(fingerprint);
   return value;
  }finally{busy=false;}
 }
 const refresh=async()=>{
  snapshot=await call('register',{component,batch:batch||null,quality});
  if(!stop.signal.aborted)render();
 };
 const refreshCatalogue=async()=>{catalogue=await call('catalogue');};
 function show(sectionName){
  section=sectionName;
  if(section!=='Certificates & Labels')certificate=null;
  status.textContent='';
  window.history.replaceState(null,'','#'+slug(section));
  render();
 }
 function choiceFields(){
  const c=select([['','All components'],...catalogue.map(p=>[p.id,p.name])]);c.value=component;
  c.onchange=()=>{component=c.value;batch='';selection.clear();recommendation=[];void refresh().catch(report);};
  const batches=catalogue.find(p=>p.id===component)?.batches??[];
  const b=select([['','All batches'],...batches.map(row=>[row.id,(row.lot||row.origin)+' · '+short(row.id)])]);b.value=batch;
  b.onchange=()=>{batch=b.value;selection.clear();recommendation=[];void refresh().catch(report);};
  const q=select([['','All QC states'],...Object.entries(qc)]);q.value=quality;
  q.onchange=()=>{quality=q.value;selection.clear();recommendation=[];void refresh().catch(report);};
  const filters=node('div','',{className:'controls screen'});
  filters.append(field('Component filter',c),field('Batch filter',b),field('Quality filter',q));
  return filters;
 }
 function overview(){
  const metrics=node('div','',{className:'metrics'});
  const stock=catalogue.reduce((n,p)=>n+p.quantity,0);
  const counts=[['Physical stock across supported components',stock],['Measured units in view',snapshot.units.length],
   ['QC exceptions in view',snapshot.units.filter(u=>!['pass','exception'].includes(u.decision)&&u.quality!=='retired').length],
   ['Available measured units in view',snapshot.units.filter(u=>u.quality==='accepted'&&!u.setId&&!u.reserved).length],
   ['Prepared sets in view',snapshot.sets.filter(s=>s.state==='allocated').length],
   ['Open sessions in view',snapshot.sessions.filter(s=>!s.completed_at).length]];
  for(const [label,count] of counts)metrics.append(node('article',label+' · '+count));
  content.append(metrics);
  const compatible=component&&snapshot.units.length&&snapshot.units.every(x=>x.nominal===snapshot.units[0].nominal&&x.kind===snapshot.units[0].kind);
  if(compatible){
   const values=snapshot.units.map(x=>Number(x.canonical)).sort((a,b)=>a-b),min=values[0],max=values.at(-1),
    mean=values.reduce((sum,value)=>sum+value,0)/values.length,
    median=(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
   const unit=snapshot.units[0].kind==='capacitance'?'pF':'Ω';
   const chart=node('section');chart.append(node('h2','Measurement distribution within view'),
    node('p','Minimum '+amount(min)+' · Maximum '+amount(max)+' · Mean '+amount(mean)+' · Median '+amount(median)+' '+unit));
   const histogram=node('div','',{className:'distribution'}),step=(max-min)/5||1;
   const frequencies=Array(5).fill(0);
   values.forEach(v=>frequencies[Math.min(4,Math.floor((v-min)/step))]++);
   frequencies.forEach((count,i)=>histogram.append(field(amount(min+i*step)+' '+unit+' · '+count,node('meter','',{max:values.length,value:count}))));
   chart.append(histogram);content.append(chart);
  }
  const recent=node('section');recent.append(node('h2','Recent measurement sessions'));
  for(const row of snapshot.sessions.slice(0,8))recent.append(node('p',row.name+' · '+row.recorded+'/'+row.expected+' · '+(row.completed_at?'Complete':'Open')));
  content.append(recent);
 }
 function bench(){
  const active=snapshot.sessions.find(s=>s.id===sessionId);
  if(active&&!active.completed_at){
   const frame=node('section');
   frame.append(node('h2',active.name),node('p',active.recorded+' of '+active.expected+' measurements recorded'));
   if(active.recorded<active.expected){
    const value=input('',{inputMode:'decimal',required:true});
    const symbols=active.kind==='capacitance'?units.capacitors:units.potentiometers;
    const symbol=select(symbols.map(s=>[s,s]));symbol.value=active.identity.nominalUnit;
    const hint=node('output');
    const update=()=>{
     try{
      const actual=scaled(value.value)*factors[symbol.value],target=scaled(active.nominal);
      if(actual<=0n)throw Error();
      const deviation=actual>target?actual-target:target-actual;
      const pass=deviation*100n*1000000000n<=target*scaled(Math.min(active.tolerance,active.criteria));
      hint.textContent=percent(Number(actual),Number(target))+' · '+(pass?'Within criteria':'Outside criteria');
     }catch{hint.textContent='Enter a measured value.';}
    };
    value.oninput=update;symbol.onchange=update;update();
    frame.append(form('Record measurement',[field('Measured value',value),field('Measured unit',symbol),hint],async()=>{
     const saved=await write('measure',{session:active.id,value:value.value,symbol:symbol.value});
     if(!saved)return;
     status.textContent='Recorded '+saved.entered+' '+saved.symbol+' · '+qc[saved.quality]+' · Bag '+saved.unit.toUpperCase();
     await refresh();
    }));
    window.requestAnimationFrame(()=>value.focus());
   }else{
    frame.append(button('Complete measurement session',async()=>{
     await write('finish',{session:active.id});sessionId='';status.textContent='Measurement session completed.';
     await refreshCatalogue();await refresh();
    }));
   }
   frame.append(button('Return to session list',async()=>{sessionId='';render();}));
   content.append(frame);return;
  }
  const pick=select([['','Select component'],...catalogue.map(p=>[p.id,p.name])]);
  const batchChoice=select([]),symbol=select([]);
  pick.value=component;
  const nominal=input('',{inputMode:'decimal',required:true}),tol=input('5',{inputMode:'decimal',required:true}),criteria=input('5',{inputMode:'decimal',required:true});
  const expected=input('1',{type:'number',min:'1',max:'250',required:true});
  const instrument=input('',{maxLength:120}),method=input('',{maxLength:200}),conditions=input('',{maxLength:240});
  function pickPart(){
   const part=catalogue.find(p=>p.id===pick.value);
   batchChoice.replaceChildren(...(part?.batches??[]).map(b=>node('option',(b.lot||b.origin)+' · '+short(b.id)+' · '+(b.remaining-b.registered)+' unregistered',{value:b.id})));
   if(!part?.batches.length)batchChoice.append(node('option','Enrol eligible opening stock',{value:''}));
   if(batch&&part?.batches.some(b=>b.id===batch))batchChoice.value=batch;
   const symbols=units[part?.category]??[];
   symbol.replaceChildren(...symbols.map(s=>node('option',s,{value:s})));
   const spec=part?.specs?.Value||part?.specs?.Resistance||'';
   const value=spec.trim().match(/^([0-9.]+)\s*(pF|nF|µF|Ω|kΩ|MΩ)/i);
   if(value){nominal.value=value[1];symbol.value=symbols.find(x=>x.toLowerCase()===value[2].toLowerCase())??symbols[0];}
   else nominal.value='';
   const t=part?.specs?.Tolerance?.match(/([0-9.]+)\s*%/);
   tol.value=t?.[1]??'';criteria.value=t?.[1]??'';
  }
  pick.onchange=pickPart;pickPart();
  content.append(form('Start session',[field('Component',pick),field('Acquisition batch',batchChoice),
   field('Nominal specification',nominal),field('Nominal unit',symbol),field('Manufacturer tolerance (%)',tol),
   field('Apparition selection tolerance (%)',criteria),field('Units to measure',expected),field('Instrument reference',instrument),
   field('Measurement method',method),field('Test conditions',conditions)],async()=>{
    if(!pick.value)throw Error('Select a component.');
    const newSession=await write('start',{component:pick.value,batch:batchChoice.value||null,nominal:nominal.value,symbol:symbol.value,
     tolerance:tol.value,criteria:criteria.value,expected:expected.value,instrument:instrument.value,method:method.value,conditions:conditions.value});
    component=pick.value;batch='';quality='';sessionId=newSession.id;status.textContent='Session saved.';
    await refreshCatalogue();await refresh();
   }));
  for(const row of snapshot.sessions.filter(s=>!s.completed_at)){
   content.append(button('Resume '+row.name+' · '+short(row.id),async()=>{sessionId=row.id;render();}));
  }
 }
 function details(unit,withQc){
  const card=node('article','',{className:'screen'});
  card.append(node('h3',unit.name+' · '+short(unit.id)),
   node('p',unit.entered+' '+unit.unit_symbol+' · '+percent(unit.canonical,unit.nominal)+' nominal deviation · '+qc[unit.decision]),
   node('p',unit.quality==='retired'?'Removed from tracked stock':unit.reserved?'Reserved':unit.setId?'In prepared set':'Component bag '+unit.id.toUpperCase()));
  card.append(button('Show measurement history',async(event)=>{
   const trigger=event.currentTarget;
   const history=await call('history',{unit:unit.id});
   const list=node('ol');for(const row of history)list.append(node('li',printDate(row.measured_at)+' · '+row.entered+' '+row.unit_symbol+' · '+qc[row.decision]+(row.reason?' · '+row.reason:'')));
   trigger.after(list);trigger.remove();
  }), button('Preview component certificate',async()=>{certificate=unit;section='Certificates & Labels';render();}));
  if(withQc&&unit.quality!=='retired'&&!unit.setId&&!unit.reserved){
   const value=input(unit.entered,{required:true,inputMode:'decimal'}),symbol=select((unit.kind==='capacitance'?units.capacitors:units.potentiometers).map(s=>[s,s]));
   symbol.value=unit.unit_symbol;
   const reason=input('',{required:true,minLength:3,maxLength:500}),qcReason=input('',{required:true,minLength:3,maxLength:500});
   const choice=select(Object.entries(qc).filter(([key])=>key!=='outside'));
   card.append(form('Save retest',[field('Retest value',value),field('Retest unit',symbol),field('Retest reason',reason)],async()=>{
    await write('retest',{unit:unit.id,expectedReading:unit.reading,value:value.value,symbol:symbol.value,reason:reason.value});
    status.textContent='Retest saved. Original reading retained.';await refresh();
   }),form('Save QC decision',[field('QC decision',choice),field('QC reason',qcReason)],async()=>{
    await write('qc',{unit:unit.id,expectedReading:unit.reading,decision:choice.value,reason:qcReason.value});
    status.textContent='QC decision saved.';await refresh();
   }));
  }
  return card;
 }
 function matching(){
  const grid=node('div','',{className:'controls'});
  const size=select([['2','Pairs'],['4','Quartets']]);size.value=String(matchSize);
  const tolerance=input(threshold,{inputMode:'decimal'});tolerance.oninput=()=>{threshold=tolerance.value;recommendation=[];};
  size.onchange=()=>{matchSize=Number(size.value);selection.clear();recommendation=[];render();};
  const bp=()=>{if(!/^\d{1,2}(\.\d{1,2})?$/.test(threshold))throw Error('Use a percentage with up to two decimal places.');return Math.round(Number(threshold)*100);};
  const choose=async()=>{
   if(!component)throw Error('Filter to one component first.');
   recommendation=matchSets(snapshot.units,matchSize,bp());render();
  };
  grid.append(field('Set size',size),field('Matching tolerance (%)',tolerance),button('Find qualifying sets',choose));
  content.append(grid);
  if(recommendation.sets){
   content.append(node('p',recommendation.sets.length+' qualifying non-overlapping sets in the loaded results.'));
   if(recommendation.best.length)content.append(button('Select best individual match',async()=>{selection=new Set(recommendation.best.map(u=>u.id));render();}));
   for(const set of recommendation.sets)content.append(button('Select '+set.map(u=>u.entered+' '+u.unit_symbol).join(' / '),async()=>{
    selection=new Set(set.map(u=>u.id));render();
   }));
  }
  if(!component){content.append(node('p','Select a component filter to compare compatible measurements.'));return;}
  for(const unit of snapshot.units.filter(u=>u.quality==='accepted'&&!u.setId&&!u.reserved)){
   const box=input('',{type:'checkbox',checked:selection.has(unit.id)});
   box.onchange=()=>{if(box.checked)selection.add(unit.id);else selection.delete(unit.id);};
   content.append(field('Select '+unit.name+' · '+unit.entered+' '+unit.unit_symbol+' · '+short(unit.id),box));
  }
  content.append(button('Prepare selected physical set',async()=>{
   if(selection.size!==matchSize)throw Error('Select exactly '+matchSize+' compatible units.');
   await write('set',{component,units:[...selection].sort(),bp:bp()});
   selection.clear();recommendation=[];status.textContent='Prepared set recorded.';await refresh();
  }));
 }
 function sets(printOnly){
  for(const set of snapshot.sets){
   const row=node('article','',{className:'screen'});
   row.append(node('h3',set.name+' · '+short(set.id)),node('p',(set.state==='allocated'?'Prepared':'Released')+' · '+amount(set.basis.spreadPercent)+'% full-set spread'));
   row.append(button('Preview set certificate',async()=>{certificate=set;section='Certificates & Labels';render();}));
   if(!printOnly&&set.state==='allocated')row.append(button('Release this set',async()=>{
    await write('release',{set:set.id});status.textContent='Set dissolved. Components released.';await refresh();
   }));
   content.append(row);
  }
 }
 function sheet(entry){
  const preview=node('section','',{className:'sheet'});
  preview.append(node('h2','Apparition Instruments Quality Control'),node('h3',entry.name),
   node('p','Bag identifier '+entry.id.toUpperCase()));
  const lines=entry.basis?.members??[{unit:entry.id,entered:entry.entered,symbol:entry.unit_symbol,measuredAt:entry.measured_at,
   manufacturerTolerance:entry.tolerance,selectionCriteria:entry.criteria,qc:entry.decision}];
  for(const line of lines)preview.append(node('p','Bag '+line.unit.toUpperCase()+' · '+line.entered+' '+line.symbol+' · '+printDate(line.measuredAt)+
   ' · '+qc[line.qc]+' · Manufacturer '+line.manufacturerTolerance+'% · Selection '+line.selectionCriteria+'%'));
  if(entry.basis)preview.append(node('p','Full-set spread '+amount(entry.basis.spreadPercent)+'% · Matching limit '+amount(entry.basis.tolerancePercent)+'%'));
  else preview.append(node('p','Nominal '+entry.identity.nominalEntered+' '+entry.identity.nominalUnit));
  preview.append(button('Print or save PDF',async()=>window.print()));
  content.append(preview);
 }
 function render(){
  nav.replaceChildren();
  for(const label of sections){
   const b=button(label,async()=>show(label));if(label===section)b.setAttribute('aria-current','true');nav.append(b);
  }
  content.replaceChildren();content.append(node('h2',section,{className:'screen'}));
  if(!['Measurement Bench','Certificates & Labels'].includes(section))content.append(choiceFields());
  if(section==='Overview')overview();
  if(section==='Measurement Bench')bench();
  if(section==='Component Register'||section==='Quality Control'){
   if(!snapshot.units.length)content.append(node('p','No typed component measurements match.'));
   snapshot.units.forEach(u=>content.append(details(u,section==='Quality Control')));
  }
  if(section==='Precision Matching')matching();
  if(section==='Allocation'){
   content.append(node('p','Prepared sets are held within the original stock pool. Marketplace exact-order allocation is gated.'));
   sets(false);
  }
  if(section==='Certificates & Labels'){
   if(certificate){sheet(certificate);content.append(button('Back to certificate list',async()=>{certificate=null;render();}));}
   else{sets(true);for(const unit of snapshot.units)content.append(button('Preview component '+short(unit.id),async()=>{certificate=unit;render();}));}
  }
 }
 void refreshCatalogue().then(refresh).then(()=>{status.textContent='Workshop records loaded.';}).catch(report);
 return {lock(){stop.abort();root.replaceChildren();}};
}
