
import {$,esc,tell,select,num,input,actions,btn,money,uid,download,printPage} from '../ui.mjs';
import {connect,table,csv} from '../connect.mjs';
import {listed} from '../parts.mjs';
import {families,layouts} from '../aftercare/model.mjs';
import {starter} from '../projects/model.mjs';
import {decode,encode,bleeds,check} from '../../circuit-forge/iv/model.mjs';
import {profiles,caption} from '../../circuit-forge/iv/profiles.mjs';
import {aim,shaft,tapers,sizes,dimensions,defaults,plan,describe,handoff,stagingKey} from './model.mjs';
const root=$('#lab'),ctx=connect();
let d=defaults(ctx.config?.family||'other'),pair=ctx.pair||decode(starter(d.family,'standard').rig);
let picks={},rows=[],message='Checking the public catalogue…',current,spin=0;
const pickup=()=>pair.side?pair.b:pair.a;
const side=()=>pair.side?'b':'a';
const wire={modern:'Modern','50s':'50s','60s':'60s'};
const details={
 lp:'Map the two pairs of controls first. Check whether the top is carved and measure each mounting depth. Use Full harness to plan different neck and bridge values together.',
 st:'This starting plan shares one tone capacitor. Confirm how your switch routes the middle and bridge positions. Change the count if the tones have separate capacitors.',
 te:'Allow for the plate, switch depth and lever clearance. Confirm the position of a reversed control plate before ordering.',
 pr:'Check the selector and coil switching. A push-pull or a partial split may require a dedicated switch, resistors or extra lugs.',
 other:'Count each control and trace shared tone capacitors. Take measurements at the tightest location or plan the positions separately.'
};
root.innerHTML=`<div class="project-bar"><div><b>Building a complete harness?</b><br><small>Set different neck and bridge values and include the switch, jack, wire and fittings.</small></div><a class="btn primary" href="/lab/harness/">Full harness →</a></div><div class="workbench"><div class="stack"><form data-do="configure" class="box stack" id="controls"></form>
 <section class="box"><span class="stamp">Before you order</span><h3>Fit comes first</h3><p id="guide"></p>
 <p>Listings match nominal values. Check bushing, spline, taper, knob fit, shaft and wiring clearance against the actual parts.</p>
 <a href="/lab/reference/">Read the component guide →</a></section></div>
 <div class="stack"><div id="quote"></div><div id="choices" class="stack"></div></div></div>`;
function form(){
 const s=pickup(),active=profiles[s.id].active;
 $('#controls').innerHTML=`<div><span class="stamp">01 / Guitar</span><h2>Configure the harness</h2></div>
 ${select('family','Layout',layouts,d.family)}
 ${select('path','Circuit',Object.fromEntries(['a','b'].map((k,i)=>[i,k.toUpperCase()+' · '+caption(pair[k])])),pair.side)}
 ${select('scope','Upgrade',aim,d.scope)}
 <div class="trio">${num('volumes','Volumes',d.volumes,1,3,1)}${num('tones','Tones',d.tones,0,3,1)}${num('caps','Caps',d.caps,0,3,1)}</div>
 <div class="pair">${num('volPot','Volume · kΩ',s.volPot,10,2000,.001)}${num('tonePot','Tone · kΩ',s.tonePot,10,2000,.001)}${num('cap','Tone cap · nF',s.cap,0,220,.001)}
 ${select('bleed','Treble bleed',active?{none:'None'}:bleeds,s.bleed)}</div>
 ${select('wire','Wiring',active?{modern:'Modern'}:wire,s.wire)}
 <small>Quantities use one circuit as the target for all matching controls. Choosing a different layout resets quantities. Use the reference button to start with its typical passive values.</small>
 <div class="actions">${btn('reference','Use layout reference')}</div>
 <div class="pair">${select('shaft','Shaft',shaft,d.shaft)}${select('body','Body type',sizes,d.body)}</div>
 ${select('taper','Taper',tapers,d.taper)}
 <details><summary>Measured pot clearances · mm</summary><p>Include washers and nut in the required thread. Enter positive measurements, leaving space for wiring.</p>
 <div class="fields">${Object.entries(dimensions).map(([k,t])=>input(k,t,d[k],'type="number" min=".001" max="999" step=".001"')).join('')}</div></details>
 <button class="primary">Update parts list</button>`;
 $('#guide').textContent=details[d.family];
 const fields=$('#controls').elements;
 fields.family.onchange=()=>{
  const fresh=defaults(fields.family.value);
  for(const k of ['volumes','tones','caps'])fields[k].value=fresh[k];
  $('#guide').textContent=details[fresh.family]
 };
 fields.path.onchange=()=>{
  const s=pair[+fields.path.value?'b':'a'];
  for(const k of ['volPot','tonePot','cap'])fields[k].value=s[k];
  const active=profiles[s.id].active;
  for(const [k,values] of [['wire',active?{modern:'Modern'}:wire],['bleed',active?{none:'None'}:bleeds]]){
   fields[k].closest('label').outerHTML=select(k,k==='wire'?'Wiring':'Treble bleed',values,s[k])
  }
 }
}
const headers=['Position','Target','Qty','SKU','Listing','Unit','Line'];
function bill(){
 return current.items.map(item=>{
  const p=item.selected?.p;
  return [item.label,describe(item),item.n,p?.sku||'—',p?.name||'Choose or source separately',p?money(p.price):'—',p?money(p.price*item.n):'—']
 })
}
const extras=()=>d.scope==='harness'?'Check separately · selector, jack, wire, hardware, shielding and any coil-switching parts. Those are outside the controls subtotal.':'Only the chosen upgrade group is included. Check associated wiring and hardware separately.';
function summary(){
 return `<h2>${esc(layouts[d.family])}</h2><p>${esc(caption(pickup()))} · ${wire[pickup().wire]} wiring · ${aim[d.scope]}</p>
 ${table(headers,bill(),'Control parts · '+money(current.sub)+' selected')}
 <p>${esc(details[d.family])}</p><p>${extras()}</p>
 <p>${current.check.map(esc).join(' · ')}</p>`
}
function cards(item){
 const label=item.label+' · '+describe(item);
 const options=Object.fromEntries(item.options.filter(o=>o.ok).map(({p})=>[p.id,p.name+' · '+money(p.price*item.n)]));
 const entries=item.options.map(({p,checks,issues})=>{
  const electrical=p.kind==='pot'?[p.taper,p.type,p.shaft].filter(Boolean).join(' · '):p.name;
  return [p.sku,money(p.price),electrical,issues.join(' · ')||checks.join(' ')]
 });
 const selected=item.selected?.p;
 return `<section class="box"><div class="line"><h3>${esc(label)}</h3><span class="key">× ${item.n}</span></div>
 ${Object.keys(options).length?select('pick-'+item.role,'Choose listing · line price',{'':'Leave on shopping list',...options},selected?.id||''):'<p class="note">No exact selectable listing. Keep this requirement on your exported list.</p>'}
 ${selected?`<p><a target="_blank" rel="noopener" href="/products/${encodeURIComponent(selected.id.toLowerCase())}/">Inspect ${esc(selected.sku)} ↗</a></p>
 <small>${esc(item.selected.checks.join(' '))}</small>`:''}
 ${entries.length?`<details><summary>Compare ${entries.length} matching value${entries.length===1?'':'s'}</summary>${table(['SKU','Unit','Details','Fit or hold'],entries,label)}</details>`:''}</section>`
}
let dirty=false;
function show(){
 if(dirty)return;
 current=plan(pickup(),d,rows,picks);
 const hash=encode(pair);
 $('#quote').innerHTML=`<section class="box folio">
 <div class="line"><span class="stamp">02 / Shopping list</span><span class="key">${side().toUpperCase()} · ${wire[pickup().wire]}</span></div>
 <h2>${aim[d.scope]}</h2><strong class="measure">${money(current.sub)}</strong><small> selected parts</small>
 <p>${esc(message)}</p>${table(headers,bill(),'Targets · '+layouts[d.family])}
 <p>${extras()}</p>
 ${current.check.length?`<div class="note">${current.check.map(t=>`<div>${esc(t)}</div>`).join('')}</div>`:'<p class="mint">Quantities covered. Confirm physical fit and review the package before adding to your basket.</p>'}
 <div class="actions">${current.transfer?btn('review','Review in upgrade builder','','primary'):''}${btn('refresh','Refresh listings')}${btn('export','CSV')}${btn('print','Print list')}${ctx.button||''}</div>
 <p><a href="/lab/response/${hash}">Model this circuit →</a> · <a href="/lab/aftercare/">Plan the installation →</a></p>
 <small>No reservation or order is created. The upgrade builder checks current listings and prices again. Only explicit selections are transferred.</small>
 </section>`;
 $('#choices').innerHTML=current.active?'':current.items.map(cards).join('');
 for(const item of current.items){
  const el=$('[name=pick-'+item.role+']');if(!el)continue;
  el.onchange=()=>{picks[item.role]=el.value;show();$('[name=pick-'+item.role+']')?.focus({preventScroll:true})}
 }
}
async function catalogue(reload=false){
 const id=++spin;
 try{
  const {catalogue:fresh}=await import('../../workshop/studio/shop-io.mjs');
  const api=await fresh(false);
  if(id!==spin)return;
  rows=listed(api.records);message=rows.length?'Public listings · exact values first. Confirm every measurement.':'No individual listings are available. You can still export a requirements list.'
 }catch{
  if(id!==spin)return;
  rows=[];message='Live listings could not be read. Refresh to retry. Your circuit list is still available.'
 }
 if(reload)picks={};show()
}
$('#controls').oninput=()=>{
 dirty=true;$('#choices').innerHTML='';
 $('#quote').innerHTML='<div class="box" role="status">Settings changed. Update the parts list to see current matches.</div>'
};
actions(root,{
 configure(v){
  const setup=Object.fromEntries(Object.keys(d).map(k=>[k,typeof d[k]==='number'?+v[k]:v[k]]));
  const k=+v.path?'b':'a';
  const s={...pair[k],volPot:+v.volPot,tonePot:+v.tonePot,cap:+v.cap,wire:v.wire,bleed:v.bleed};
  if(s.cap>0&&s.cap<1)throw Error('Use 0 or a tone capacitor of at least 1 nF.');
  plan(check(s),setup,rows);
  pair={...pair,[k]:s,side:+v.path};d=setup;dirty=false;picks={};show();tell('Select the listings for this layout.')
 },
 reference(){
  d=defaults($('#controls').elements.family.value);
  pair=decode(starter(d.family,pair.tuning).rig);
  pair.a.bleed=pair.b.bleed='none';dirty=false;picks={};form();show();tell('Passive reference loaded. Confirm the controls on your guitar.')
 },
 export(){download('apparition-control-parts.csv',csv([[layouts[d.family],caption(pickup()),wire[pickup().wire],aim[d.scope]],headers,...bill(),['Selected parts',money(current.sub)],...current.check.map(t=>[t]),[extras()]]),'text/csv')},
 print(){printPage('Control shopping list',summary())},
 refresh(){return catalogue(true)},
 review(){
  const token=uid();
  sessionStorage.setItem(stagingKey,JSON.stringify(handoff(pair,d,picks,rows,token,Date.now())));
  location.assign('/lab/upgrade/?plan='+token)
 },
 checkpoint(){
  const lines=current.items.map(i=>i.n+' × '+i.label+' '+describe(i)+' · '+(i.selected?.p.sku||'unselected'));
  ctx.save({family:d.family,rig:encode(pair),tuning:pair.tuning},aim[d.scope],(lines.join(' / ')+'. Selected subtotal '+money(current.sub)+'. Recheck price and fit.').slice(0,470))
 }
});
form();show();catalogue();
