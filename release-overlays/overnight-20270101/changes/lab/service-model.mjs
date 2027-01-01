export const tasks={strings:'String change',setup:'Full setup',repair:'Repair',maintenance:'Maintenance',mod:'Modification'};
export const measures={relief:'Relief',actionBass:'Bass action',actionTreble:'Treble action',neckBass:'Neck bass',neckTreble:'Neck treble',bridgeBass:'Bridge bass',bridgeTreble:'Bridge treble'};
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v);
const line=(v,n)=>typeof v==='string'&&v.length<=n;
const id=k=>typeof k==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(k);
const price=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
export function validBook(rows){
 return Array.isArray(rows)&&rows.length<=60&&new Set(rows.map(g=>g.id)).size===rows.length&&rows.every(g=>
  id(g.id)&&line(g.name,100)&&g.name.trim()&&date(g.start)&&[g.setup,g.strings].every(n=>Number.isInteger(n)&&n>0&&n<=1500)&&
  Array.isArray(g.events)&&g.events.length<=500&&g.events.every(e=>id(e.id)&&date(e.date)&&Object.hasOwn(tasks,e.kind)&&line(e.notes,600)&&line(e.tuning,90)&&price(e.cost)&&
  e.mm&&Object.entries(e.mm).every(([k,v])=>Object.hasOwn(measures,k)&&Number.isFinite(v)&&v>=0&&v<=20))&&
  Array.isArray(g.plans)&&g.plans.length<=100&&g.plans.every(m=>id(m.id)&&line(m.name,150)&&price(m.parts)&&price(m.labour)&&typeof m.done==='boolean'));
}
export function due(g,kind){
 const last=g.events.filter(e=>e.kind===kind).map(e=>e.date).sort().at(-1)||g.start;
 const d=new Date(last);d.setUTCDate(d.getUTCDate()+g[kind]);return d.toISOString().slice(0,10);
}
export function calendar(g,stamp=new Date()){
 const basic=d=>d.replaceAll('-','');
 const encode=s=>s.replace(/([\\;,])/g,'\\$1').replace(/[\n\r]+/g,' ');
 const fold=line=>{let current='',n=0;for(const c of line){const bytes=new TextEncoder().encode(c).length;if(n+bytes>73){current+='\r\n ';n=1}n+=bytes;current+=c}return current};
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Apparition Instruments//Workshop//EN',...['strings','setup'].flatMap(k=>[
 'BEGIN:VEVENT','UID:'+g.id+'-'+k+'@apparitioninstruments.co.uk','DTSTAMP:'+stamp.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),
 'DTSTART;VALUE=DATE:'+basic(due(g,k)),'SUMMARY:'+tasks[k]+' - '+encode(g.name),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Workshop reminder','TRIGGER:-P1D','END:VALARM','END:VEVENT']),'END:VCALENDAR',''].map(fold).join('\r\n');
}
export const costs=plans=>plans.reduce((n,m)=>n+(m.done?0:m.parts+m.labour),0);
export const delta=(a,b)=>Object.entries(measures).filter(([k])=>k in a.mm||k in b.mm).map(([k,label])=>[label,a.mm[k],b.mm[k],k in a.mm&&k in b.mm?+(b.mm[k]-a.mm[k]).toFixed(2):null]);
export function height(current,target){
 if([current,target].some(n=>!Number.isFinite(n)||n<.1||n>20))throw Error('Enter gaps between 0.1 and 20 mm.');
 return Math.abs(current-target)<.005?'At target':(target>current?'Lower':'Raise')+' pickup by '+Math.abs(current-target).toFixed(2)+' mm';
}
