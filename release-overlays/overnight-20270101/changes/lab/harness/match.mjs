import {compatibility} from '../upgrade-model.mjs';
import {verifySpec,parse,auxiliary,dimensions,valueOf,tapers,shafts} from './spec.mjs';
const tapFor=(s,r)=>r.key[0]==='v'?s.volumeTaper:s.toneTaper;
function classify(r,s,part){
 const rig={...s,source:'passive',pot:r.value,cap:r.value,taper:tapFor(s,r)};
 const {issues,checks}=compatibility(part,rig);
 if(part.kind==='pot'){
  if(s.body!=='any'&&String(part.type||'').toLowerCase()!==s.body)issues.push('Check pot type');
  if(/reverse/i.test(part.taper)&&rig.taper==='audio')issues.push('Reverse taper');
  if(/push|pull/i.test(part.type))issues.push('Confirm switching manually');
  if(!/^(standard|mini)$/i.test(part.type||''))checks.push('Confirm the body and switch type');
  if(['push','two'].includes(s.split))issues.push('Choose push-pull positions manually');
 }
 if(!Number.isInteger(part.stock)||part.stock<=0)issues.push('Unavailable');
 if(!Number.isSafeInteger(part.price)||part.price<=0)issues.push('Unpriced');
 const sig=JSON.stringify([part.sku,part.name,part.value,part.kind,part.taper,part.type,part.shaft,part.record?.physicalSpecs,part.record?.technicalSpecs,part.specs]);
 return {part,issues,checks,sig,ok:issues.length===0}
}
export function report(brief,parts){
 const {settings:s,circuits}=parse(brief),conditions=[];
 const entries=verifySpec(s,circuits).map(row=>{
  const options=parts.filter(p=>p.kind===row.kind&&p.value===row.value).map(p=>classify(row,s,p))
    .sort((a,b)=>Number(b.ok)-Number(a.ok)||a.part.price-b.part.price||a.part.id.localeCompare(b.part.id));
  const selected=options.find(x=>x.ok&&x.part.id===s.picks[row.key]);
  if(s.picks[row.key]&&!selected)conditions.push(row.label+' · saved choice no longer matches. Change or clear it.');
  return {...row,options,selected}
 });
 const selected=new Map();
 let subtotal=0;
 for(const {selected:choice} of entries){
  if(!choice)continue;
  const {part:p,sig}=choice;
  const line=selected.get(p.id)||{id:p.id,quantity:0,price:p.price,sig};
  line.quantity++;selected.set(p.id,line);subtotal+=p.price
 }
 if(!Number.isSafeInteger(subtotal))throw Error('Check the listing prices.');
 for(const row of selected.values())if(row.quantity>parts.find(p=>p.id===row.id).stock)conditions.push('Combined quantity unavailable · '+row.id);
 const lines=Array.from(selected.values());
 const extra=auxiliary(s);
 const open=entries.filter(r=>!r.selected).length+extra.filter(r=>r.source).length;
 return {entries,extra,open,subtotal,conditions,lines,canAdd:!!lines.length&&!conditions.length}
}
export function reprice(brief,parts){
 const r=report(brief,parts);
 if(!r.canAdd)throw Error('Review the selected controls before adding them.');
 return {resolved:r.lines,total:r.subtotal}
}
export function pickFirst(brief,parts){
 const allocated=new Map(),picks={};
 for(const r of report(brief,parts).entries){
  const option=r.options.find(o=>o.ok&&(allocated.get(o.part.id)||0)<o.part.stock);
  if(!option)continue;
  const id=option.part.id;
  picks[r.key]=id;allocated.set(id,(allocated.get(id)||0)+1)
 }
 return picks
}
export function bill(brief,parts){
 const {settings:s}=parse(brief);
 const r=report(brief,parts);
 return [...r.entries.map(x=>({role:x.label,detail:[valueOf(x),...x.kind==='pot'?[tapers[tapFor(s,x)],shafts[s.shaft]]:[]].join(' · '),qty:1,sku:x.selected?.part.sku||'',price:x.selected?.part.price})),
 ...r.extra.filter(x=>x.source).map(x=>({role:x.label,detail:x.value,qty:x.n,sku:''}))];
}
export const measurements=s=>Object.entries(dimensions).filter(([k])=>s[k]).map(([k,label])=>label+' '+s[k]+' mm').join(' · ')||'No measured clearances';
