import {$,esc,select,input,num,money,btn,tell,actions,download,printPage,uid} from '../ui.mjs';
import {connect,store,choose,table,csv} from '../connect.mjs';
import {starter,merge,version} from '../projects/model.mjs';
import {bleeds,decode,encode} from '../../circuit-forge/iv/model.mjs';
import {families,layouts,wiring,shafts,tapers,bodies,dimensions,accessories,channels,targets,passive,auxiliary,valueOf,blank,apply,handoff,parse} from './spec.mjs';
import {listed} from '../parts.mjs';
import {report,reprice,pickFirst,bill,measurements} from './match.mjs';
import {mapDiagram} from './diagram.mjs';

const ctx=connect(),root=$('#lab');
const steps=['Controls','Hardware','Listings','Review'];
const head=['Position','Specification','Qty','Listing','Unit'];
const base=family=>{const pair=decode(starter(family,ctx.config?.tuning||'standard').rig);pair.b.bleed='none';return pair};
const button=(k)=>btn('next','Next · '+steps[k]+' →',k,'primary');
const role=k=>k==='v'?'Volume':k==='t'?'Tone':k==='b'?'Bleed':'Cap';
const device=ctx.config;
let family=device?.family||'lp',pair=ctx.pair||base(family),s=device?.harness||blank(family),step=0;
let rows=[],status='Checking the public catalogue…',epoch=0,serial=0,dirty=false,posted=false,adding=false;
const circuits=()=>targets(pair);
const brief=()=>handoff(family,circuits(),s);
const familyLabels={lp:'Start with A for neck, B for bridge. Confirm both mounting depths on a carved top.',st:'Check the middle pickup and blade wiring. A shared capacitor counts once.',te:'Check plate orientation and blade depth with the plate fitted.',pr:'Confirm the selector, tap or split wiring and shaft clearance on your specific model.',other:'Trace the existing controls before choosing a replacement layout.'};
function change(){epoch++;dirty=true;posted=false}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
function controlForm(){
 const double=s.layout==='dual',c=circuits();
 return `<h2>Shape the circuit</h2>
 <form class="arrange" data-do="controls">
 <div class="pair">${select('family','Guitar family',families,family)}${select('layout','Control layout',layouts,s.layout)}</div>
 <small>${familyLabels[family]} Changing family loads passive starting values. A master volume uses A for the shared controls.</small>
 ${channels(s.layout).map((label,i)=>`<fieldset class="branch"><legend>${i?'B':'A'} · ${label}</legend><div class="pair">
  ${!i||double?num('volPot'+i,'Volume · kΩ',c[i].volPot,10,2000,.001):''}
  ${s.layout!=='volume'?num('tonePot'+i,'Tone · kΩ',c[i].tonePot,10,2000,.001):''}
  ${s.layout!=='volume'&&(!i||s.layout!=='shared')?num('cap'+i,'Tone cap · nF',c[i].cap,0,220,.001):''}
  ${!i||double?select('bleed'+i,'Treble bleed',bleeds,c[i].bleed)+select('wire'+i,'Wiring',wiring,c[i].wire):''}
 </div></fieldset>`).join('')}
 <small>Use 0 for no capacitor. Controls are passive. Shared layouts apply the master settings to both branches when saved.</small>
 <div class="actions">${double?btn('mirror','Copy neck to bridge'):''}${btn('preset','500 kΩ · 22 nF')}${btn('single','250 kΩ · 47 nF')}</div>
 <div class="steps-end"><a href="/lab/response/${encode(pair)}">Model in Response ↗</a><button class="primary">Next · Hardware →</button></div></form>`
}
function hardware(){
 return `<h2>Check fit &amp; hardware</h2><form data-do="hardware" class="arrange">
 <div class="pair">${select('shaft','Pot shaft',shafts,s.shaft)+select('body','Pot type',bodies,s.body)}
 ${select('volumeTaper','Volume taper',tapers,s.volumeTaper)+select('toneTaper','Tone taper',tapers,s.toneTaper)}</div>
 <fieldset class="branch"><legend>Clearances · mm</legend>
 <small>Optional. Measure the tightest position. Include the nut and washers in the thread needed. Allow space for wiring.</small>
 <div class="pair">${Object.entries(dimensions).map(([k,t])=>input(k,t,s[k],'type="number" min=".001" max="999.999" step=".001"')).join('')}</div></fieldset>
 <div class="pair">${Object.entries(accessories).map(([k,[t,m]])=>select(k,t,k==='split'&&s.layout==='volume'?Object.fromEntries(Object.entries(m).filter(([key])=>key!=='two')):m,s[k])+(k==='wire'?num('cm','Total wire · cm',s.cm,1,1000,1):'')).join('')}</div>
 <small>Selector, jack, wire and fittings stay on your workshop list. Confirm knob fit on each shaft. For push-pull builds, specify the pot positions manually.</small>
 <div class="steps-end">${btn('next','← Controls',0)}<button class="primary">Next · Listings →</button></div></form>`
}
function listings(r){
 return `<h2>Match your parts</h2><p>${esc(status)}</p>
 <div class="actions">${rows.length?btn('suggest','Suggest available matches'):''}${btn('clear','Clear listings')}${btn('refresh','Refresh prices')}</div>
 <p>Suggestions start with the lowest listed unit price for each target, in order. Confirm all measurements before buying. Missing dimensions still need checking.</p>
 ${r.entries.map(x=>{
  const list=Object.fromEntries(x.options.filter(o=>o.ok).map(({part:p})=>[p.id,p.name+' · '+money(p.price)]));
  const id=s.picks[x.key]||'';
  if(id&&!Object.hasOwn(list,id))list[id]='Unavailable · clear this choice';
  return `<div class="buyline">${select('pick-'+x.key,x.label+' · '+valueOf(x),{'':'Source separately',...list},id)}
   ${x.selected?`<p><a href="/products/${encodeURIComponent(id.toLowerCase())}/" target="_blank" rel="noopener">${esc(x.selected.part.sku)} ↗</a><br><small>${esc(x.selected.checks.join(' '))}</small></p>`:''}
   ${x.options.length?`<details><summary>Compare ${x.options.length} · fit and availability</summary><ol>${x.options.map(({part,issues,checks})=>`<li><b>${esc(part.sku)} · ${money(part.price)}</b><br>${esc([...issues,...checks].join(' · '))}</li>`).join('')}</ol></details>`:'<small>No exact listing available. Keep this line in the brief.</small>'}</div>`
 }).join('')}
 <div class="steps-end">${btn('next','← Hardware',1)}${button(3)}</div>`
}
function lines(){
 return bill(brief(),rows).map(x=>[x.role,x.detail,x.qty,x.sku||'Source separately',x.price?money(x.price):'—'])
}
const other=()=>auxiliary(s).filter(r=>!r.source).map(r=>r.value).join(' · ');
const wireText=()=>s.layout==='dual'?'Neck '+wiring[pair.a.wire]+' · Bridge '+wiring[pair.b.wire]:wiring[pair.a.wire];
function sheet(r){
 return `<h3>${families[family]} · ${layouts[s.layout]}</h3><p>${wireText()} · ${measurements(s)}</p>
 ${table(head,lines(),'One harness · '+money(r.subtotal)+' in selected listings')}
 <p>${other()}</p><p>${esc(r.conditions.join(' '))}</p>
 <small>Confirm selector depth, shaft and knob fit, grounding, switching and wire lengths with the instrument. Unpriced parts, delivery and assembly are excluded.</small>`
}
function review(r){
 const chosen=r.lines.map(x=>[rows.find(p=>p.id===x.id).sku,x.quantity,money(x.price*x.quantity)]);
 return `<h2>Review your build</h2>${sheet(r)}
 <div class="actions rule">${btn('print','Print list')}${btn('csv','CSV')}${btn('brief','Download workshop brief')}</div>
 <p>The JSON brief contains specifications and listing IDs. It excludes your guitar’s name, notes, account and prices. Keep it to reopen the build or give a copy to your workshop.</p>
 ${chosen.length?table(['Selected SKU','Qty','Line price'],chosen,'For the basket · '+money(r.subtotal)):''}
 <p>${r.open} lines to source separately. Only selected listings can go into your basket. Prices and availability are checked again.</p>
 ${r.canAdd&&!posted?`<form data-do="basket" class="stack"><label class="line"><input type="checkbox" name="confirmed" required> I’ve checked fit, quantities and the separate items above.</label><button class="primary">Add selected listings · ${money(r.subtotal)}</button></form>`:''}
 ${posted?'<p class="mint">Selected listings added. <a href="/basket/">Review basket →</a></p>':''}
 <div class="steps-end">${btn('next','← Listings',2)}<a href="/lab/aftercare/?job=harness&layout=${family}">Installation checklist →</a></div>`
}
function summary(r){
 return `<div class="line"><span class="stamp">Build sheet · ${families[family]}</span><strong class="mint">${money(r.subtotal)}</strong></div>
 <div class="layout-map">${mapDiagram(s,circuits())}</div>
 <h2>${layouts[s.layout]}</h2><small>${wireText()} · Selected parts only</small>
 <div class="summary-details">${r.entries.map(r=>`<div class="spec-line"><span>${r.label}${r.selected?' ✓':''}</span><strong>${valueOf(r)}</strong></div>`).join('')}
 <p>${esc(accessories.selector[1][s.selector])} · ${esc(accessories.jack[1][s.jack])}</p>
 <small>Control key only. Use a wiring diagram for connections and a measured template for drilling.</small></div>
 ${r.conditions.length?`<p class="note">${esc(r.conditions.join(' '))}</p>`:''}`
}
function mount(){
 if(!passive(pair)){
  root.innerHTML='<section class="box"><h2>Active pickup selected</h2><p>Automatic matching is for passive circuits. Confirm the maker’s wiring or choose a different project above.</p><a href="/lab/reference/">Component guide →</a></section>';return
 }
 const r=report(brief(),rows);
 root.innerHTML=`<div class="tabs266" aria-label="Build steps">${steps.map((t,i)=>`<button data-do="next" data-key="${i}" ${i===step?'aria-current="step"':''}>0${i+1} · ${t}</button>`).join('')}</div>
 <div class="atelier"><section class="box" id="editor" tabindex="-1">${[controlForm,hardware,listings,review][step](r)}</section>
 <aside class="box folio summary266" id="summary">${summary(r)}</aside></div>
 <section class="box rule"><h3>Keep this build</h3>
 ${ctx.project?`<p>Record as a new version of <b>${esc(ctx.project.name)}</b>. This maps the controls to A and B and keeps your earlier versions intact. A different family changes the project layout. Check pickup models separately.</p>${ctx.button}`:
 `<form data-do="start" class="actions">${input('name','Guitar name')}<button>Save as a new guitar</button></form>`}
 <small> Saved locally in this browser. Anyone with this profile can see the project. Open Projects to send it to your account.</small>
 <details><summary>Open a workshop brief</summary><label>Apparition harness JSON<input id="import266" type="file" accept=".json,application/json"></label><small>Opening a brief replaces the controls and fit inputs here. No project changes until you save.</small></details></section>`;
 const link=$('#editor a[href^="/lab/response/"]');if(link){link.target='_blank';link.rel='noopener'}
}
function read(silent=false){
 const f=$('#editor form');if(!f||step>1)return;
 if(!(silent?f.checkValidity():f.reportValidity()))throw Error('Check the highlighted field.');
 const d=Object.fromEntries(new FormData(f));
 let next={...s},other=pair;
 if(!step){
  const c=circuits();
  c.forEach((v,i)=>{for(const k of Object.keys(v))if(Object.hasOwn(d,k+i))v[k]=typeof v[k]==='number'?+d[k+i]:d[k+i]});
  other=apply(pair,s,c)
 }else for(const [k,v] of Object.entries(d))next[k]=k==='cm'?+v:v;
 if(encode(other)!==encode(pair)||JSON.stringify(s)!==JSON.stringify(next)){
  if(encode(other)!==encode(pair)||['shaft','body','volumeTaper','toneTaper','split',...Object.keys(dimensions)].some(k=>s[k]!==next[k]))next.picks={};
  handoff(family,targets(other),next);
  pair=other;s=next;change()
 }
}
function move(n){
 read();step=+n;mount();$('#editor').focus()
}
function setStarter(kind){
 const c=circuits();
 for(const v of c)Object.assign(v,{volPot:kind,tonePot:kind,cap:kind===500?22:47,bleed:'none'});
 pair=apply(pair,s,c);s={...s,picks:{}};change();mount()
}
root.addEventListener('input',e=>{
 const el=e.target;
 if(!el.closest('#editor')||step>1)return;
 change();
 if(['family','layout'].includes(el.name))return;
 try{
  read(true);$('#summary').innerHTML=summary(report(brief(),rows));
  const a=$('#editor a[href^="/lab/response/"]');if(a)a.href='/lab/response/'+encode(pair)
 }catch{$('#summary').innerHTML='<p role="status">Finish entering valid values to update your build.</p>'}
});
root.addEventListener('change',async e=>{
 const {name,value,files}=e.target;
 try{
  if(name==='family'||name==='layout'){
   if(name==='family'){family=value;s=blank(family);pair=base(family)}
   else s={...s,layout:value,split:value==='volume'&&s.split==='two'?'push':s.split,picks:{}};
   pair=apply(pair,s,circuits());change();mount();$('[name='+name+']').focus()
  }else if(name?.startsWith('pick-')){
   const key=name.slice(5),picks={...s.picks};
   if(value)picks[key]=value;else delete picks[key];
   s={...s,picks};change();mount();$('[name='+name+']').focus({preventScroll:true})
  }else if(e.target.id==='import266'&&files[0]){
   const v=epoch,file=files[0];
   if(file.size>16000)throw Error('Choose a workshop brief under 16 kB.');
   const b=parse(JSON.parse(await file.text()));
   if(!e.target.isConnected||v!==epoch||!confirm('Replace the working controls, fit and hardware with this brief?'))return;
   const updated=apply(pair,b.settings,b.circuits);
   family=b.family;pair=updated;s=b.settings;step=0;change();mount();tell('Brief loaded. Check the controls and current listings.')
  }
 }catch(ex){tell(ex instanceof SyntaxError?'Choose a valid workshop brief.':ex.message)}
});
async function catalogue(){
 const seq=++serial;
 try{
  const {catalogue:live}=await import('../../workshop/studio/shop-io.mjs');
  const data=await live(false);
  if(seq!==serial)return;
  rows=listed(data.records);status=rows.length?'Public catalogue · exact values only.':'No individual listings are available. You can still save a brief.'
 }catch{if(seq!==serial)return;rows=[];status='Catalogue unavailable. Retry or export your requirements.'}
 epoch++;
 if(step>=2)mount();else if(passive(pair)&&$('#summary'))$('#summary').innerHTML=summary(report(brief(),rows))
}
actions(root,{
 controls:()=>move(1),hardware:()=>move(2),next:move,
 preset:()=>setStarter(500),single:()=>setStarter(250),
 mirror(){read();const [a]=circuits();pair=apply(pair,s,[a,{...a}]);s={...s,picks:{}};change();mount()},
 suggest(){s={...s,picks:pickFirst(brief(),rows)};change();mount();tell('Review each suggested listing and any unknown dimensions.')},
 clear(){s={...s,picks:{}};change();mount()},
 refresh(){return catalogue()},
 print(){printPage('Harness parts list',sheet(report(brief(),rows)))},
 csv(){download('Apparition-harness.csv',csv([[families[family],layouts[s.layout],wireText(),measurements(s)],head,...lines(),[other()],...report(brief(),rows).conditions.map(x=>[x])]),'text/csv')},
 brief(){download('Apparition-harness.json',JSON.stringify(brief(),null,2));dirty=false},
 checkpoint(){
  read();
  if(ctx.save({family,rig:encode(pair),harness:s},'Full harness · '+families[family],layouts[s.layout]+' · '+wireText()+'. Recheck prices and fit.'))dirty=false
 },
 start(d){
  read();const name=d.name.trim();if(!name)throw Error('Name your guitar.');
  const data=store(),config={...starter(family,pair.tuning),rig:encode(pair),harness:s};
  const project={name,id:uid(),service:'',history:[version(config,'Full harness','plan','Check reference dimensions and fit before installation.')]};
  data.save(merge(data.data,project));choose(project.id);dirty=false;location.assign('/lab/projects/')
 },
 async basket(d,form){
  if(!d.confirmed||adding||posted||step!==3)return;
  adding=true;form.inert=true;
  try{
   const v=epoch,harness=brief(),estimate=reprice(harness,rows);
   const lines=estimate.resolved.map(({id,quantity})=>({id,quantity}));
   const {commit}=await import('../package.mjs');
   await commit({harness,lines,estimate,current:()=>epoch===v&&form.isConnected&&step===3});
   posted=true;epoch++;mount();tell('Selected listings added. Review your basket.')
  }finally{adding=false;form.inert=false}
 }
});
mount();if(passive(pair))catalogue();
