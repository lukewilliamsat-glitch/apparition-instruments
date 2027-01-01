import {stages,kinds} from './model.mjs';
import {layouts,guide,kinds as jobs} from '../../lab/aftercare/model.mjs';
import {esc,money,fmt,btn,select,input} from '../../lab/ui.mjs';

const index=records=>new Map(records.map(x=>[x.id,x]));
export function assemble(b,today){
 const orders=index(b.orders),lots=index(b.lots),suppliers=index(b.suppliers),cases=new Map();
 for(const ticket of b.tickets){
  if(!ticket.build)continue;
  if(!cases.has(ticket.build))cases.set(ticket.build,[]);
  cases.get(ticket.build).push(ticket)
 }
 return b.builds.map(build=>{
  const tickets=cases.get(build.id)||[];
  const open=tickets.filter(t=>t.status!=='Resolved'),late=open.filter(t=>t.due<today);
  const lines=build.parts.map(({lot:id,qty})=>{
   const lot=lots.get(id),order=orders.get(lot.order),supplier=suppliers.get(order.supplier);
   return {lot,order,supplier,qty}
  });
  // Allocate freight by units. Round only the final total, as on the build card.
  const pence=Math.round(lines.reduce((n,{order:o,qty})=>n+qty*(o.unit*o.qty+o.shipping)/o.qty,0));
  const archived=build.record.length===stages.length-1;
  const text=[build.name,build.type,stages[build.record.length],
    ...lines.flatMap(({lot,order,supplier})=>[lot.name,order.sku,order.name,supplier.name]),...tickets.map(t=>t.name)].join(' ').toLowerCase();
  return {build,lines,tickets,open,late,pence,archived,text}
 })
}
const filters={all:'All stages',working:'In assembly',complete:'Archived',open:'Active cases',late:'Overdue follow-ups'};
export function search(rows,text='',filter='all'){
 const terms=text.trim().toLowerCase().split(/\s+/);
 return rows.filter(r=>terms.every(t=>r.text.includes(t))&&({all:true,working:!r.archived,complete:r.archived,open:r.open.length>0,late:r.late.length>0})[filter])
}
const defaults=new Map([['Les Paul harness','lp'],['Strat harness','st'],['Tele harness','te']]);
// The card receives only fixed vocabulary, ISO stage dates and a public URL.
// Never pass a board record, reference, note or contact detail to the renderer.
export function handover(x,kind,family,day){
 if(!kinds.includes(x.type)||x.record.length!==stages.length-1||x.record.some((r,i)=>!/^\d{4}-\d\d-\d\d$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date||r.date>day||i&&r.date<x.record[i-1].date))throw Error('Check the four recorded stage dates before making a card.');
 if(x.type!=='Custom assembly'&&kind!==(x.type==='Treble bleed'?'bleed':'harness'))throw Error('Check the guide type.');
 const link='https://apparitioninstruments.co.uk'+guide(kind,family);
 return {label:jobs[kind],layout:layouts[family],dates:x.record.map(r=>r.date),link}
}
function exportForm(r,current){
 if(!r.archived)return '<p>Record all four assembly stages to prepare a handover card.</p>';
 if(!current)return '<p>Open or save the shared board to enable customer cards.</p>';
 const type=r.build.type,k=type==='Treble bleed'?'bleed':'harness';
 return `<form data-do="handover" class="row">
  <h3>Customer handover</h3>
  <input type="hidden" name="build" value="${esc(r.build.id)}">
  ${select('kind','Installation guide',type==='Custom assembly'?{'':'Choose a guide',...jobs}:{[k]:jobs[k]},type==='Custom assembly'?'':k)}
  ${select('family','Guitar layout',{'':'Choose a layout',...layouts},defaults.get(type)||'')}
  <p>The PNG shows the selected guide, layout and four recorded dates. Its QR code links to a blank checklist. It leaves out references, notes, costs and cases.</p>
  ${r.open.length?'<p><strong>This build has an active case.</strong> Check it before sharing the card.</p>':''}
  <button>Download customer card</button></form>`
}
export function finder(){
 return `<section class="box"><h2>Build history</h2>
 <p>Follow a supplier or lot through every linked assembly and support case. Unlinked cases stay in Support.</p>
 <div class="pair">${input('match','Supplier, SKU, order, lot, build or case','','type="search" maxlength="120" autocomplete="off"')}${select('progress','Show',filters,'all')}</div>
 <p id="hits" role="status"></p><div id="chains"></div></section>`
}
export function results(rows,page,selected,day,current){
 const per=12,start=page*per;
 const choices=rows.slice(start,start+per);
 const r=choices.find(v=>v.build.id===selected)??choices[0];
 if(!r)return '<p>No matching builds. Check the search or start a new assembly.</p>';
 return `<div class="pair"><div>
 <div class="actions">${page?btn('range','← Previous',page-1):''}${rows.length>start+per?btn('range','Next →',page+1):''}</div>
 ${choices.map(v=>`<article class="row"><button data-do="inspect" aria-pressed="${r===v}" data-key="${esc(v.build.id)}">${esc(v.build.name)}</button>
 <p>${esc(v.build.type)} · ${stages[v.build.record.length]}</p>
 <small>${v.lines.reduce((n,l)=>n+l.qty,0)} pcs · ${money(v.pence)} · ${v.open.length} active cases${v.late.length?' · '+v.late.length+' overdue':''}</small></article>`).join('')}</div>
 <div id="build-view"><h3 tabindex="-1">${esc(r.build.name)} · ${esc(r.build.type)}</h3>
 <p class="gold">${money(r.pence)} allocated parts including freight</p>
 <h3>Provenance</h3>${r.lines.map(({order,lot,supplier,qty})=>`<div class="row"><b>${qty} × ${esc(order.sku)}</b>
 <p>${esc(supplier.name)} · ${esc(order.name)} → ${esc(lot.name)}<br>${fmt(lot.date)} · ${esc(lot.verdict)} · ${esc(lot.qc)}</p></div>`).join('')}
 <h3>Bench checks</h3>${r.build.record.map((v,i)=>`<p><b>${stages[i+1]}</b> · ${fmt(v.date)}<br>${esc(v.note)}</p>`).join('')||'<p>Planned</p>'}
 <h3>Support history</h3>${r.tickets.map(t=>`<details class="row"><summary>${esc(t.name)} · ${esc(t.priority)} · ${esc(t.status)}${t.status==='Resolved'?'':(t.due<day?' · overdue ':' · due ')+fmt(t.due)}</summary>
 <p>${esc(t.topic)}</p>${t.notes.map(n=>`<p>${fmt(n.date)} · ${esc(n.body)}</p>`).join('')}</details>`).join('')||'<p>No linked cases.</p>'}
 ${exportForm(r,current)}</div></div>`
}
