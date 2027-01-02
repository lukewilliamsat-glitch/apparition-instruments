import {item,fresh,simulate,validate} from './production.mjs';
import {parse,fixed,verifySpec,auxiliary,valueOf,tapers,shafts} from '../../lab/harness/spec.mjs';
import {assess,unit,categories,label,display,delta,percent} from '../../verified/measurement.mjs';
export const title='apparition-run-1';
const must=(ok,msg='Check the saved production record.')=>{if(!ok)throw Error(msg)};
export const toInt=(n,scale=1000)=>{
 if(typeof n!=='string'||!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(n)||!Number.isSafeInteger(Math.round(+n*scale))||Math.round(+n*scale)/scale!==+n)throw Error('Enter a non-negative number with the precision shown.');
 return Math.round(+n*scale)
};
const val=(key,x)=>({key,nominal:Math.round(1000*x)});
function network(code,i){
 return [val('b'+i,code==='prs'?.18:1),...(code==='duncan'?[val('r'+i,150)]:[])]
}
export function required(brief){
 const {settings,circuits}=parse(brief);
 const rows=verifySpec(settings,circuits);
 return rows.flatMap(r=>r.kind==='bleed'?network(r.value,r.key[1]):[val(r.key,r.value)])
}
export function individual(kind,target,num){
 must([1,2].includes(num)&&['cap','pot','bleed'].includes(kind),'Choose a single or a pair.');
 if(kind==='bleed')must(['prs','cap','duncan'].includes(target));
 else must(Number.isInteger(target)&&target>=1&&target<=2000000,'Use a positive target up to 2,000 in the displayed units.');
 return Array.from({length:num},(_,i)=>kind==='bleed'?network(target,i):[{key:(kind==='cap'?'c':'v')+i,nominal:target}]).flat()
}
export function materials(brief){
 const {settings:s,circuits}=parse(brief),lines=new Map();
 for(const x of verifySpec(s,circuits)){
  const taper=x.kind==='pot'?' · '+tapers[x.key.startsWith('v')?s.volumeTaper:s.toneTaper]+' · '+shafts[s.shaft]:'';
  const pick=s.picks[x.key];
  const spec=({pot:'Pot',cap:'Tone cap',bleed:'Treble bleed'})[x.kind]+' · '+valueOf(x)+taper;
  const name=pick?'ID '+pick:spec;
  const line=lines.get(name)||{name,qty:0,spec,kind:x.kind,value:x.value};
  must(line.kind===x.kind&&line.value===x.value,'One listing was used for different targets. Clear the conflicting choices and export the brief again.');
  line.qty+=x.n;lines.set(name,line)
 }
 for(const r of auxiliary(s).filter(x=>x.source)){
  if(r.key==='split'&&['push','two'].includes(s.split))continue;
  const name=r.label+' · '+r.value;
  lines.set(name,{name,qty:r.n,spec:r.value})
 }
 return [...lines.values()]
}
export function fromBrief(data,day){
 const brief=parse(data);
 const plan=fresh(['lp','te','st'].includes(brief.family)?brief.family:'custom',day);
 plan.items=materials(brief).map(m=>item(m.name,m.qty));
 return {plan:validate(plan),brief,category:brief.family,profile:required(brief)}
}
export function doc(p,name,meta){
 const d={format:title,name:name.trim(),plan:p,brief:meta.brief,category:meta.category,profile:meta.profile};
 return inspect(d)
}
export function inspect(d){
 must(fixed(d,['format','name','plan','brief','category','profile'])&&d.format===title);
 must(typeof d.name==='string'&&d.name.trim()&&d.name.length<=90&&!/[\u0000-\u001f]/.test(d.name),'Give the production plan a name.');
 must(typeof d.category==='string'&&Object.hasOwn(categories,d.category)&&Array.isArray(d.profile));
 validate(d.plan);must(new TextEncoder().encode(JSON.stringify(d)).length<440000,'Keep the run under 440 kB.');
 if(d.profile.length){
  must(d.profile.every(r=>fixed(r,['key','nominal'])));
  assess(d.profile.map(r=>({...r,tol:500,value:r.nominal})),0)
 }
 if(d.brief!==null){
  const list=required(d.brief);
  must(d.category===d.brief.family&&list.length===d.profile.length&&list.every((x,i)=>d.profile[i].key===x.key&&d.profile[i].nominal===x.nominal));
  for(const l of materials(d.brief))must(d.plan.items.some(m=>m.name===l.name&&m.per===l.qty),'Keep the original harness lines and quantities. Save your changes as a standalone estimate to depart from this brief.')
 }else if(d.profile.length){
  const rows=d.profile,nom=rows[0].nominal;
  const ref=individual(d.category,d.category==='bleed'?(nom===180?'prs':rows.some(r=>r.key==='r0')?'duncan':'cap'):nom,rows.some(r=>r.key.endsWith('1'))?2:1);
  must(rows.length===ref.length&&rows.every((r,i)=>r.key===ref[i].key&&r.nominal===ref[i].nominal))
 }else must(d.category==='custom');
 return d
}
export function measure(meta,d){
 const readings=meta.profile.map(r=>({...r,value:toInt(d['value'+r.key]),tol:toInt(d['tol'+r.key],100)}));
 const pair=toInt(d.pair,100),result=assess(readings,pair);
 const payload={readings:readings.map(({key,value,tol})=>({key,value,tol})),pair,unit:+d.piece,trace:d.trace?.trim()||'',
  confirmed:d.confirmed==='on',inspected:d.inspected==='on',functionTest:d.functionTest==='on'};
 return {payload,result,readings,table:readings.map(r=>[label(r.key,meta.category),display(r.key,r.nominal),display(r.key,r.value),percent(delta(r.value,r.nominal)),Math.abs(r.value-r.nominal)*10000<=r.nominal*r.tol?'Pass':'Hold'])}
}
export function history(a,b,day,money){
 const first=simulate(a,day),second=simulate(b,day);
 const fmt=x=>x==null?'Incomplete':money(x);
 const rows=[['Units',a.qty,b.qty],['Finish',a.targetDate,b.targetDate],['Unit price',fmt(a.price),fmt(b.price)],['Parts',fmt(first.complete?first.parts:null),fmt(second.complete?second.parts:null)],['Profit after labour',fmt(first.forecast?.after),fmt(second.forecast?.after)],['Target price',fmt(first.floor),fmt(second.floor)]];
 const lines=(plan)=>new Map(plan.items.flatMap(m=>m.quotes.map(q=>[q.id,[m.name,q.vendor+' · '+q.currency+' '+(q.unit/10000).toFixed(4)+' · FX '+q.rate/1e6+' · MOQ '+q.moq+' · ×'+q.pack+' · '+money(q.freight)+' freight · '+q.extra/100+'% · '+q.lead+' days'+(m.preferred===q.id?' · pinned':'')]])));
 const before=lines(a),after=lines(b);
 for(const key of new Set([...before.keys(),...after.keys()])){
  const x=before.get(key),y=after.get(key);
  if(x?.[1]!==y?.[1]||x?.[0]!==y?.[0])rows.push([(x?.[0]||y[0])+' quote',x?.[1]||'—',y?.[1]||'—'])
 }
 const parts=p=>new Map(p.items.map(m=>[m.id,m.name+' × '+m.per+' · '+m.spares+' spare · '+m.held+' provided at '+money(m.carried)]));
 const one=parts(a),two=parts(b);
 for(const key of new Set([...one.keys(),...two.keys()]))if(one.get(key)!==two.get(key))rows.push(['Material',one.get(key)||'—',two.get(key)||'—']);
 return rows
}
