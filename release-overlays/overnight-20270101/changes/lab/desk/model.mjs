import {validBook,measures,tasks,calendar,due,costs} from '../service-model.mjs';
import {validJobs} from '../aftercare/model.mjs';
import {validLibrary} from '../taper/model.mjs';

export const vaults={
 service:['Service book',validBook,60],
 aftercare:['Installation jobs',validJobs,40],
 tapers:['Pot comparisons',validLibrary,32]
};
const cash=ns=>ns.reduce((n,x)=>n+x,0);
const delta=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
export function overview(book,today){
 const schedule=book.flatMap(g=>['strings','setup'].map(key=>{
  const day=due(g,key);
  return {id:g.id,name:g.name,key,day,days:delta(today,day)}
 })).sort((a,b)=>a.days-b.days||a.name.localeCompare(b.name));
 const visits=book.flatMap(g=>g.events.map(e=>({...e,guitar:g.name,guitarId:g.id}))).sort((a,b)=>b.date.localeCompare(a.date));
 const next=book.flatMap(g=>g.plans.filter(p=>!p.done).map(p=>({...p,guitar:g.name,guitarId:g.id})));
 const spend=cash(visits.filter(e=>e.date<=today&&delta(e.date,today)<365).map(e=>e.cost));
 return {schedule,visits,next,spend,outstanding:cash(book.map(g=>costs(g.plans))),urgent:schedule.filter(x=>x.days<=0).length}
}
export const relative=d=>d<0?(-d)+' day'+(d===-1?'':'s')+' overdue':d===0?'Due today':d===1?'Tomorrow':'In '+d+' days';
export function series(g,k){
 if(!g||!Object.hasOwn(measures,k))return [];
 return g.events.filter(e=>Object.hasOwn(e.mm,k)).map(e=>({day:e.date,val:e.mm[k]})).reverse().sort((a,b)=>a.day.localeCompare(b.day));
}
export function allReminders(rows,stamp=new Date()){
 if(!rows.length)throw Error('Choose a guitar first.');
 const events=rows.map(g=>calendar(g,stamp));
 return events[0].split('BEGIN:VEVENT')[0]+events.map(s=>s.slice(s.indexOf('BEGIN:VEVENT'),s.indexOf('END:VCALENDAR'))).join('')+'END:VCALENDAR\r\n';
}
const csvCell=val=>{
 const s=String(val??'').replace(/[\r\n]+/g,' ');
 return '"'+(/^\s*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
};
export function visitsCSV(visits){
 const header=['Guitar','Date','Visit','Spent GBP','Tuning','Notes',...Object.values(measures).map(k=>k+' mm')];
 const rows=visits.map(e=>[e.guitar,e.date,tasks[e.kind],(e.cost/100).toFixed(2),e.tuning,e.notes,...Object.keys(measures).map(k=>e.mm[k])]);
 return '\ufeff'+[header,...rows].map(line=>line.map(csvCell).join(',')).join('\r\n')+'\r\n'
}
// File restore is additive. No edited record can replace a local copy.
const only=(o,fields)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>fields.includes(k));
const unique=rows=>new Set(rows.map(v=>v.id)).size===rows.length;
function known(k,r){
 if(k==='service'){
  const ids=['events','plans'];
  return only(r,['id','name','strings','setup','start',...ids])&&ids.every(key=>unique(r[key]))&&
   r.events.every(e=>only(e,['id','date','kind','cost','notes','tuning','mm'])&&only(e.mm,Object.keys(measures))&&e.date>='1900-01-01'&&e.date<'9990-01-01')&&
   r.plans.every(p=>only(p,['id','name','parts','labour','done']))&&r.start>='1900-01-01'&&r.start<'9990-01-01';
 }
 if(k==='aftercare')return only(r,['id','kind','family','title','day','checks','notes','metric','before','after','held','closed']);
 return only(r,['id','label','value'])&&only(r.value,['a','b','load'])&&['a','b'].every(side=>only(r.value[side],['total','points']));
}
const MAX=3000000;
export function pack(kind,rows){
 if(!Object.hasOwn(vaults,kind)||!vaults[kind][1](rows)||!rows.every(r=>known(kind,r)))throw Error('Check the records before exporting.');
 const text=JSON.stringify({app:'apparition-workshop',version:1,kind,rows});
 if(new TextEncoder().encode(text).length>MAX)throw Error('This file would be too large to restore. Select a smaller collection.');
 return text
}
export function inspect(text){
 try{
  if(typeof text!=='string'||text.length>MAX)throw Error();
  const r=JSON.parse(text);
  if(!only(r,['app','version','kind','rows'])||r.app!=='apparition-workshop'||r.version!==1||typeof r.kind!=='string')throw Error();
  pack(r.kind,r.rows);return r
 }catch{throw Error('Choose an intact Apparition Workshop JSON backup up to 3 MB. No changes made.')}
}
export function additions(kind,local,incoming){
 const have=new Map(local.map(r=>[r.id,r]));
 const selected=incoming.filter(r=>!have.has(r.id));
 const same=incoming.filter(r=>have.has(r.id)&&JSON.stringify(have.get(r.id))===JSON.stringify(r)).length;
 const skipped=incoming.length-selected.length-same;
 const rows=[...local,...selected];
 if(rows.length>vaults[kind][2])throw Error('There is not enough room in this collection to add the new records.');
 if(kind==='service'){
  const refs=rows.flatMap(g=>g.events.filter(e=>e.id.startsWith('job-')));
  if(!unique(refs))throw Error('A job is already attached to another guitar. No additions made.')
 }
 if(!vaults[kind][1](rows))throw Error('Combined records are invalid.');
 return {same,skipped,count:selected.length,rows}
}
