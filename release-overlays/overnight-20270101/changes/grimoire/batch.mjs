import {units,parseReadings,calculate,saveBatch,restoreBatch,exportMatches} from './batch-model.mjs?v=251';
const root=document.getElementById('batch-match');
const q=s=>root.querySelector(s);
const f=Object.fromEntries([...root.querySelectorAll('[data-bm]')].map(n=>[n.dataset.bm,n]));
const action=id=>q('[data-bm-'+id+']');
const pad=n=>String(n).padStart(2,'0');
function note(text){action('status').textContent=text}
function add(parent,tag,s,cls){
 const n=document.createElement(tag);if(s!=null)n.textContent=s;
 if(cls)n.className=cls;parent.append(n);return n;
}
const percent=v=>v!==0&&Math.abs(v)<.0005?(v<0?'−':'')+'<0.001%':(v<0?'−':'')+Math.abs(v).toFixed(3)+'%';
const display=n=>Number(n.toPrecision(12)).toString();
const model=document.createElement('button'),holder=document.createElement('div');
model.type='button';model.textContent='Model a set in Signal Forge';holder.className='bm-handoff';
q('.bm-export').append(model);q('.bm-export').after(holder);
let attempts=0;
model.onclick=async()=>{
 const batch=result,token=generation;
 if(!batch?.groups.length)return;
 model.disabled=true;
 try{
  const name='./batch-forge.mjs?v=253'+(attempts?'&retry='+attempts:'');
  const {mountStudy}=await import(name);
  if(batch!==result||token!==generation)return;
  mountStudy(holder,batch);model.hidden=true;
 }catch{
  attempts++;
  if(batch===result&&token===generation)holder.textContent='Signal Forge could not load. Try again or export the readings.';
 }finally{model.disabled=false}
};
const drafts=new Map(),histories=new Map();
let unit='nF',generation=0,result=null;
const defaults=u=>({unit:u,size:2,ideal:['22','0.022','180','500','500000'][units.indexOf(u)],spec:['kΩ','Ω'].includes(u)?'10':'5',limit:'2',raw:''});
const read=()=>({unit,size:Number(f.size.value),ideal:f.ideal.value.trim(),spec:f.spec.value.trim(),limit:f.limit.value.trim(),raw:f.raw.value});
function invalidate(){
 generation++;result=null;holder.replaceChildren();model.disabled=false;model.hidden=true;note('');q('.bm-output').hidden=true;
 action('table').replaceChildren();action('chart').replaceChildren();
}
function apply(model){
 invalidate();unit=model.unit;
 for(const [key,field] of Object.entries(f))field.value=model[key];
 action('unit').textContent='in '+unit;action('undo').hidden=!histories.has(unit);
}
function backup(target=unit){
 drafts.set(unit,read());histories.set(target,drafts.get(target)||defaults(target));
}
function unitChange(){
 if(f.unit.value===unit)return;
 const next=f.unit.value;drafts.set(unit,read());
 apply(drafts.get(next)||defaults(next));
 note('Switched to the '+unit+' draft. Readings are kept separately for each unit.');
}
for(const [key,field] of Object.entries(f)){
 if(key==='unit')field.addEventListener('change',unitChange);
 else field.addEventListener('input',invalidate);
}
action('reset').onclick=()=>{backup();apply({...read(),raw:''});f.raw.focus()};
action('undo').onclick=()=>{
 const prior=histories.get(unit);if(!prior)return;
 histories.delete(unit);apply(prior);note('Previous entries restored.');f.raw.focus();
};
const chart=r=>{
 const {unit,ideal,spec}=r.settings;
 const [low,high]=r.range,host=action('chart');
 const qualified=[...r.groups.flatMap(g=>g.members),...r.held];
 if(qualified.length<2||low===high)return;
 const bars=Array(15).fill(0);
 for(const item of qualified)bars[Math.max(0,Math.min(14,Math.floor((Number(item.value)-low)*15/(high-low))))]++;
 const max=Math.max(...bars);
 const wrap=add(host,'div',null,'bm-plot');
 wrap.setAttribute('aria-hidden','true');
 for(const [i,n] of bars.entries()){
  const box=add(wrap,'span',null,i===7?'bm-mid':'');
  const bar=add(box,'i');bar.style.height=(n/max*76)+'%';
  if(n)add(box,'b',String(n));
 }
 const axis=add(host,'div',null,'bm-axis');
 for(const label of [display(low),ideal+' '+unit,display(high)])add(axis,'span',label);
 add(host,'p','Distribution of '+qualified.length+' in-tolerance readings across ±'+spec+'%. The centre bar straddles the nominal value.','bm-fine');
};
function draw(r){
 const {size,ideal,unit,spec,limit}=r.settings,term=size===2?'pair':'quad';
 const tally=r.groups.length;
 action('title').textContent=tally+' matched '+term+(tally===1?'':'s')+' from '+r.total+' parts';
 action('summary').textContent=ideal+' '+unit+' ±'+spec+'% · Match limit '+limit+'%'+(tally?' · Widest set '+percent(r.worst):'')+
  ' · '+r.held.length+' in tolerance, left over · '+r.outside.length+' outside tolerance';
 model.hidden=!tally;chart(r);
 const host=action('table');
 function block(title){
  const table=add(host,'table');add(table,'caption',title);
  const header=table.createTHead().insertRow();
  for(const label of ['Set','Bag',unit,'From nominal','Spread'])add(header,'th',label).scope='col';
  return table.createTBody();
 }
 function row(body,label,part,spread,first){
  const line=body.insertRow();if(first)line.className='bm-break';
  add(line,'td',label);add(line,'th',part.label).scope='row';add(line,'td',part.value);
  add(line,'td',(part.deviation>0?'+':'')+percent(part.deviation));
  add(line,'td',spread);
 }
 if(tally){
  const body=block('Matched sets');
  r.groups.forEach((group,i)=>group.members.forEach((part,n)=>row(body,pad(i+1),part,n===0?percent(group.percent):'',!n)));
 }
 for(const [title,items] of [['In tolerance, no set assigned',r.held],['Outside nominal tolerance',r.outside]]){
  if(!items.length)continue;
  const body=block(title);for(const part of items)row(body,'—',part,'—',false);
 }
 q('.bm-output').hidden=false;
}
function run(){
 invalidate();
 try{
  const computed=calculate(read());draw(computed);result=computed;
  action('title').focus({preventScroll:true});
  action('title').scrollIntoView({block:'start',behavior:'instant'});
 }catch(e){note(e.message)}
}
action('go').onclick=run;
action('sample').onclick=()=>{
 backup('nF');
 apply({...defaults('nF'),raw:['21.4','22','21.7','22.08','22.9','23.6','22.91','21.99','22.07','21.12'].map((x,i)=>'C'+pad(i+1)+'  '+x).join('\n')});
 run();
};
function download(name,text,mime){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:mime}));
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
action('results').onclick=()=>{if(result)download('Apparition-Matched-Sets.csv',exportMatches(result),'text/csv;charset=utf-8')};
action('save').onclick=()=>{if(result)download('Apparition-Readings.json',saveBatch(read()),'application/json')};
action('print').onclick=()=>{
 if(!result)return;document.body.classList.add('bm-print');
 try{window.print()}catch{document.body.classList.remove('bm-print');note('Choose Print from the browser menu.')}
};
window.addEventListener('afterprint',()=>document.body.classList.remove('bm-print'));
action('open').onclick=()=>action('file').click();
action('file').onchange=async()=>{
 const file=action('file').files[0];action('file').value='';
 if(!file)return;
 const key=++generation;
 try{
  if(file.size>145000)throw Error('Choose a file under 145 KB.');
  const raw=await file.text();if(key!==generation)return;
  if(/\.json$/i.test(file.name)){
   const value=restoreBatch(raw);backup(value.unit);apply(value);run();
  }else{
   parseReadings(raw);backup();apply({...read(),raw});note('Readings opened. Check the unit and limits before matching.');
  }
 }catch(e){if(key===generation)note(e instanceof SyntaxError?'This is not a saved batch. Check the file.':e.message)}
};
function visit(){
 if(location.hash==='#batch-match'){
  root.open=true;requestAnimationFrame(()=>root.scrollIntoView({block:'start',behavior:'instant'}));
 }
}
root.hidden=false;unit=f.unit.value;action('unit').textContent='in '+unit;
window.addEventListener('hashchange',visit);
window.addEventListener('pagehide',()=>{generation++});
visit();
