import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),read=p=>readFileSync(resolve(root,p),'utf8'),write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor '+a);return s.replace(a,()=>b)};
const file='admin/orders/reconciliation-worklist.mjs';
let s=read(file);
s=once(s,"if(summary.kind==='review'||summary.kind==='unknown'||summary.kind==='partial'||summary.kind==='estimated'||!c)tags.push('review');","if(!tags.length&&(summary.kind==='review'||summary.kind==='unknown'||summary.kind==='partial'||summary.kind==='estimated'||!c))tags.push('review');");
const index=s.indexOf('const labels=');assert.ok(index>0);
s=s.slice(0,index)+String.raw`
const labels={all:'All outstanding',advertising:'Advertising',acquisition:'Acquisition',fulfilment:'Packing / postage',unsaved:'Unsaved record',review:'Other review / estimates',unavailable:'Unavailable / changed',unchecked:'Not checked'};
export function mountWorklist({root,el,path}){
 const box=el('details',undefined,'nexus-order-queue');
 const header=el('summary',undefined,'nexus-queue-head'),heading=el('div',undefined,'nexus-queue-heading'),eyebrow=el('small','NEXUS / FINANCIAL OPERATIONS'),title=el('span','Reconciliation'),status=el('span','Checking financial coverage…','nexus-queue-status'),toggle=el('span','Review queue','nexus-queue-toggle');
 heading.append(eyebrow,title,status);header.append(heading,toggle);
 const metrics=el('div',undefined,'nexus-queue-metrics'),body=el('div',undefined,'nexus-queue-body'),controls=el('div',undefined,'nexus-queue-toolbar'),select=el('select'),list=el('div',undefined,'nexus-queue-list'),footer=el('div',undefined,'nexus-queue-footer'),prev=el('button','Previous','button'),next=el('button','Next','button'),pageInfo=el('span');
 select.setAttribute('aria-label','Reconciliation category');status.setAttribute('role','status');prev.type=next.type='button';
 for(const [key,label] of Object.entries(labels)){const o=el('option',label);o.value=key;select.append(o);}
 controls.append(el('label','Filter issues'),select);controls.firstChild.htmlFor='nexus-queue-filter';select.id='nexus-queue-filter';footer.append(pageInfo,prev,next);body.append(controls,list,footer);box.append(header,metrics,body);root.append(box);
 let rows=null,page=0,concealed=false;const size=8;
 function paint(){
  list.replaceChildren();metrics.replaceChildren();footer.hidden=true;
  if(concealed||rows===null){status.textContent=concealed?'Sign in again to view reconciliation.':'Classification unavailable — refresh Orders.';controls.hidden=true;box.open=false;return;}
  controls.hidden=false;
  const eligible=rows.filter(x=>!x.tags.includes('excluded')),outstanding=eligible.filter(x=>!x.tags.includes('ready')),unchecked=outstanding.filter(x=>x.tags.includes('unchecked')).length;
  const checked=eligible.length-unchecked;
  status.textContent=(outstanding.length-unchecked)+' to review · '+checked+'/'+eligible.length+' checked'+(unchecked?' · '+unchecked+' pending':'');
  for(const [key,label] of [['advertising','Advertising'],['acquisition','Acquisition'],['fulfilment','Fulfilment'],['unsaved','Unsaved']]){
   const n=outstanding.filter(x=>x.tags.includes(key)).length,chip=el('button',undefined,'nexus-queue-chip');chip.type='button';chip.append(el('span',String(n),'nexus-queue-count'),el('span',label));
   chip.setAttribute('aria-label',label+': '+n+' orders. Open review queue');chip.addEventListener('click',()=>{box.open=true;select.value=key;page=0;paint();select.focus()});metrics.append(chip);
  }
  for(const opt of select.options){const n=opt.value==='all'?outstanding.length:outstanding.filter(x=>x.tags.includes(opt.value)).length;opt.textContent=labels[opt.value]+' ('+n+')';}
  const chosen=select.value==='all'?outstanding:outstanding.filter(x=>x.tags.includes(select.value));
  if(!chosen.length){list.append(el('p','No matching outstanding orders.','nexus-queue-empty'));return;}
  page=Math.min(page,Math.floor((chosen.length-1)/size));const table=el('table',undefined,'nexus-queue-table'),thead=el('thead'),tr=el('tr');
  for(const name of ['Order','Review category','Next action']){const th=el('th',name);th.scope='col';tr.append(th);}thead.append(tr);const tbody=el('tbody');
  for(const {order,summary,tags} of chosen.slice(page*size,(page+1)*size)){
   const row=el('tr'),ref=el('td'),a=el('a',order.reference);a.href=path('/admin/orders/?id='+encodeURIComponent(order.id));ref.append(a);const category=el('td',undefined,'nexus-queue-tags');
   for(const k of tags)category.append(el('span',labels[k]||k,'nexus-queue-tag'));
   const reason=summary?.advertisingReview?.reasons?.[0]||({acquisition:'Review acquisition evidence in ECLIPSE.',fulfilment:'Check recorded packing and postage.',unsaved:'Open ECLIPSE to review and save the record.',unavailable:'Refresh current evidence.',unchecked:'Financial evidence not checked.',review:'Review the financial inputs and estimates.'}[tags[0]]||'Review current financial evidence.');
   row.append(ref,category,el('td',reason,'nexus-queue-reason'));tbody.append(row);
  }
  table.append(thead,tbody);list.append(table);
  footer.hidden=false;pageInfo.textContent=(page*size+1)+'–'+Math.min((page+1)*size,chosen.length)+' of '+chosen.length+' · Categories may overlap';prev.disabled=page===0;next.disabled=(page+1)*size>=chosen.length;
 }
 select.addEventListener('change',()=>{page=0;paint()});prev.addEventListener('click',()=>{page=Math.max(0,page-1);paint()});next.addEventListener('click',()=>{page++;paint()});
 box.addEventListener('toggle',()=>{toggle.textContent=box.open?'Close queue':'Review queue'});
 return {update(value){if(concealed)return;rows=value;paint();},conceal(){concealed=true;rows=null;paint();controls.hidden=true;}};
}
`;
write(file,s);
const css=String.raw`
/* Orders-only compact operational reconciliation. */
.nexus-finance-controls{margin:12px 0 18px!important;padding:0!important;display:grid;gap:10px;min-width:0}
.nexus-finance-controls>.eclipse-actions{display:flex!important;align-items:end;flex-wrap:wrap;gap:12px;margin:0}
.nexus-finance-controls>.eclipse-actions label{display:flex;flex-direction:column;gap:6px;max-width:100%;min-width:165px}
.nexus-finance-controls>.eclipse-actions select{width:100%;min-width:0}
.nexus-finance-controls>.eclipse-actions .button{min-height:40px;margin:0;padding:8px 14px;background:#191c20;color:#d7c494;border:1px solid #665a40}
.nexus-finance-controls>.nexus-finance-status{margin:0;font-size:12px;color:#a8adb3}
.nexus-order-queue{background:#15181b;border:1px solid #34383d;border-radius:5px;min-width:0;margin:0!important;padding:0!important;color:#e7e8ea}
.nexus-order-queue summary{list-style:none;cursor:pointer}
.nexus-order-queue summary::-webkit-details-marker{display:none}
.nexus-queue-head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:15px 18px!important}
.nexus-queue-heading{display:grid;gap:4px;min-width:0}
.nexus-queue-heading>small{font-size:10px;letter-spacing:.13em;color:#c6b17d;font-weight:600}
.nexus-queue-heading>span:nth-child(2){font-size:17px;font-weight:600;letter-spacing:.015em}
.nexus-queue-status{font-size:12px;color:#b9bec4;line-height:1.45}
.nexus-queue-toggle{color:#d5c18d;font-size:12px;white-space:nowrap;border:1px solid #65583a;border-radius:3px;padding:8px 12px}
.nexus-queue-toggle:after{content:"  +"}
.nexus-order-queue[open] .nexus-queue-toggle:after{content:"  −"}
.nexus-queue-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:#34383d;border-top:1px solid #34383d}
.nexus-queue-chip{appearance:none;text-align:left;display:flex!important;gap:10px;align-items:center;padding:10px 14px!important;margin:0!important;border:0!important;border-radius:0!important;background:#1b1e22!important;color:#b9bec4!important;min-width:0;font-size:12px!important;cursor:pointer}
.nexus-queue-chip:hover{background:#25292d!important;color:#fff!important}
.nexus-queue-count{font-size:18px;font-weight:600;color:#ddc995;font-variant-numeric:tabular-nums}
.nexus-order-queue:not([open])>.nexus-queue-metrics{display:none}
.nexus-order-queue:not([open])>.nexus-queue-body{display:none}
.nexus-queue-body{padding:14px 18px 16px;min-width:0}
.nexus-queue-toolbar{display:flex;align-items:center;gap:12px;margin:0 0 12px}
.nexus-queue-toolbar label{font-size:12px;color:#c1c5ca}
.nexus-queue-toolbar select{width:auto!important;max-width:100%;min-width:0;font-size:13px}
.nexus-queue-list{overflow-x:auto}
.nexus-queue-table{border-collapse:collapse;width:100%;font-size:12px;table-layout:auto}
.nexus-queue-table th{text-align:left;color:#9da3ab;font-weight:500;font-size:10px;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid #383c40;padding:9px 10px;white-space:nowrap}
.nexus-queue-table td{padding:10px;border-bottom:1px solid #2d3136;vertical-align:middle;line-height:1.4}
.nexus-queue-table td:first-child{white-space:nowrap;font-weight:600}
.nexus-queue-table a{color:#dfc78c;text-decoration:none}
.nexus-queue-table a:hover{text-decoration:underline}
.nexus-queue-tags{min-width:130px}
.nexus-queue-tag{display:inline-block;margin:2px 5px 2px 0;padding:3px 6px;border:1px solid #4c4a3e;border-radius:3px;background:#24241f;color:#d3c6a4;font-size:11px}
.nexus-queue-reason{color:#b9bec4;max-width:450px}
.nexus-queue-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding-top:12px;font-size:11px;color:#a8adb3}
.nexus-queue-footer>span{margin-right:auto}
.nexus-queue-footer button{padding:6px 12px!important;background:#22262a!important;border:1px solid #45494e!important;color:#d4d7db!important;margin:0!important;min-height:32px}
.nexus-queue-footer button:disabled{opacity:.35}
.nexus-queue-empty{color:#b9bec4;font-size:13px;padding:10px 0;margin:0}
.nexus-order-queue [hidden]{display:none!important}
.nexus-order-queue :focus-visible{outline:2px solid #d7c18a;outline-offset:2px}
@media(max-width:700px){.nexus-queue-head{padding:12px!important}.nexus-queue-body{padding:10px}.nexus-queue-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.nexus-queue-toolbar{flex-wrap:wrap}.nexus-queue-table{min-width:540px}.nexus-queue-footer{flex-wrap:wrap}.nexus-queue-toggle{padding:6px 8px}.nexus-queue-status{font-size:11px}}
`;
write('admin/orders/reconciliation.css',css);
s=read('admin/orders/app.mjs');
s=once(s,"'eclipse-finance'),actions=el('div',undefined,'eclipse-actions')","'eclipse-finance nexus-finance-controls'),actions=el('div',undefined,'eclipse-actions')");
s=once(s,"financeMessage=el('p','Financial summaries load automatically for matching orders.');","financeMessage=el('p','Financial summaries load automatically for matching orders.','nexus-finance-status');");
s=once(s,"financeLoad.textContent='Retry financial summaries';","financeLoad.textContent='Refresh financial evidence';");
s=once(s,"./reconciliation-worklist.mjs?build=nexus-wave7","./reconciliation-worklist.mjs?build=nexus-wave8");
write('admin/orders/app.mjs',s);
s=read('admin/orders/index.html');
s=once(s,'app.mjs?build=nexus-wave7','app.mjs?build=nexus-wave8');
s=once(s,'</head>','<link rel="stylesheet" href="./reconciliation.css?build=nexus-wave8">\n</head>');
write('admin/orders/index.html',s);
console.log('Compact collapsed reconciliation layout applied; only Orders files changed.');
