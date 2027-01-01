// Summarise the very same candidate the editor will send. No URLs or storage.
import {facts,stage} from './guitar-record.mjs?v=246';
import {canonical} from './domain.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

export function changesFrom(record,payload){
 const next={local:{version:1,electronics:payload.snapshot.electronics},workspace:payload.workspace};
 const old=facts(record),fresh=facts(next),rows=[];
 function diff(label,a,b){
  if(a!==b)rows.push({label,before:a||'—',after:b||'—'});
 }
 const first=record.snapshot.metadata,last=payload.snapshot.metadata;
 diff('Guitar',first.title,last.title);
 for(const [key,label] of [['manufacturer','Manufacturer'],['model','Model'],['year','Year']]){
  diff(label,first.instrument[key],last.instrument[key]);
 }
 diff('Wiring status',stage(record.revision),stage({name:payload.name}));
 for(const key of new Set([...old.keys(),...fresh.keys()]))diff(key,old.get(key),fresh.get(key));
 // Some changes, e.g. a switch position, can leave all component values intact.
 if(canonical(record.snapshot.electronics)!==canonical(payload.snapshot.electronics)){
  const a=record.snapshot.electronics.instrument,b=payload.snapshot.electronics.instrument;
  if(a&&b)diff('Selector position',a.selector.selection,b.selector.selection);
  if(!rows.some(r=>old.has(r.label)&&r.label!=='Tuning'||r.label==='Selector position')){
   diff('Circuit settings','Stored circuit','Updated circuit');
  }
 }
 const hidden=[];
 if(first.instrument.serial!==last.instrument.serial)hidden.push('Serial number');
 if(first.instrument.notes!==last.instrument.notes)hidden.push('Instrument notes');
 return {rows,hidden};
}

export function mountReview(el,form,preview){
 const box=el('details',null,'gr-review'),title=el('summary','Review changes'),list=el('div');
 box.append(title,list);box.hidden=true;
 let current;
 function update(){
  if(!current||!box.open)return;
  list.replaceChildren();
  try{
   const {rows,hidden}=changesFrom(current,preview());
   if(rows.length){
    const table=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
    for(const s of ['Setting','Saved','Draft']){const th=el('th',s);th.scope='col';tr.append(th)}
    head.append(tr);
    for(const {label,before,after} of rows){
     const row=el('tr'),th=el('th',label);th.scope='row';
     row.append(th,el('td',before),el('td',after));body.append(row);
    }
    table.append(head,body);list.append(table);
   }else list.append(el('p','The guitar and control settings shown here match the saved revision.'));
   if(hidden.length)list.append(el('small','Also edited · '+hidden.join(' and ')+'.'));
   list.append(el('small','Review any bench sheet separately. Saving adds a revision and keeps the previous one.'));
  }catch{list.append(el('p','Check the name, measurements and guitar details to preview this revision.'))}
 }
 box.addEventListener('toggle',update);
 form.addEventListener('input',update);
 form.addEventListener('change',update);
 return {box,show(record){
  current=record;list.replaceChildren();box.hidden=!record;
  if(!record){box.open=false;return}
  title.textContent='Review changes from revision '+record.project.version;
  update();
 }};
}
