import {marking,matching,scan} from './numbers.mjs?v=grimoire-c1f2e23110e0fe03';
import {trails} from './trails.mjs?v=grimoire-c1f2e23110e0fe03';
const $=q=>document.querySelector(q),all=q=>Array.from(document.querySelectorAll(q));
const u=new URL(location.href);
function link(text,href){const a=document.createElement('a');a.textContent=text;a.href=href;return a}
function reading(){
 const bar=$('[data-reading]'),id=bar.dataset.reading,route=trails.find(x=>x.id===u.searchParams.get('trail')&&x.steps.some(v=>v.id===id));
 if(!route)return;
 const where=route.steps.findIndex(s=>s.id===id),tracker=$('.g-route'),back=bar.querySelector('a');
 // Leave circuit, installation and project state with its own page.
 const stepLink=(i,label)=>link(label,route.steps[i].url+'?trail='+route.id);
 back.href='/luthier-hub/#path-'+route.id;back.textContent='← '+route.tag;
 tracker.hidden=false;
 if(where)tracker.append(stepLink(where-1,'Previous'));
 tracker.append(document.createTextNode('Step '+(where+1)+' of '+route.steps.length));
 const next=where<route.steps.length-1?stepLink(where+1,'Next guide →'):link('Finish path →',back.href);
 tracker.append(next);
 const tail=document.createElement('div');tail.className='g2 g-resume';
 tail.append(where<route.steps.length-1?stepLink(where+1,'Continue · '+route.steps[where+1].title+' →'):link('Return to '+route.tag+' →',back.href));
 $('.g-bench').before(tail);
}
function atlas(){
 for(const b of all('[data-fig]'))b.onclick=()=>{
  for(const other of all('[data-fig]'))other.setAttribute('aria-pressed',String(b===other));
  for(const plate of all('[data-plate]')){
   if(plate.dataset.plate===b.dataset.fig)plate.querySelector('img').loading='eager';
   plate.hidden=plate.dataset.plate!==b.dataset.fig;
  }
 };
 const tabs=all('[data-question]'),areas=all('.g-choice');
 function show(id){
  if(!tabs.some(b=>b.dataset.question===id))id=tabs[0].dataset.question;
  tabs.forEach(b=>{if(b.dataset.question===id)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
  areas.forEach(a=>a.hidden=a.id!=='path-'+id);
 }
 function load(){
  if(location.hash==='#intent-wire'||location.hash==='#intent-kit')show('harness');
  else if(location.hash.startsWith('#path-'))show(location.hash.slice(6));
 }
 tabs.forEach(b=>b.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();show(b.dataset.question);
  const next=new URL(location.href);next.hash=b.hash;
  try{history.replaceState(history.state,'',next)}catch{}
  if(matchMedia('(max-width:800px)').matches){
   const pane=document.getElementById(b.hash.slice(1));pane.tabIndex=-1;pane.focus({preventScroll:true});pane.scrollIntoView({block:'start'});
  }
 }));
 show(tabs[0].dataset.question);load();addEventListener('hashchange',load);
}
function worksheet(box){
 const kind=box.dataset.sheet,field=k=>box.querySelector('[name="'+k+'"]'),get=k=>field(k).value.trim();
 const reading=box.querySelector('.g-reading'),part=box.querySelector('.g-part');
 const fmt=n=>Number(n).toLocaleString('en-GB',{maximumFractionDigits:9});
 function draw(){
  if(part){part.hidden=true;part.removeAttribute('href')}
  try{
   if(kind==='decode'){
    const {pf,tol,code}=marking(get('code'));
    reading.textContent=code+'   ·   '+fmt(pf)+' pF   =   '+fmt(pf/1000)+' nF   =   '+fmt(pf/1e6)+' µF'+
     (tol?'   ·   ±'+tol+'%   ('+fmt(pf*(100-tol)/1e5)+'–'+fmt(pf*(100+tol)/1e5)+' nF)':'   ·   Tolerance unspecified');
    const option=({22000:['CDE 225P · 22 nF','/products/cde-022/'],47000:['CDE 225P · 47 nF','/products/cde-047/'],1000:['1 nF treble bleed guide','/luthier-hub/treble-bleeds/'],180:['PRS-style treble bleed','/products/bleed-prs/']})[pf];
    if(option){part.hidden=false;part.href=option[1];part.textContent='Explore this value · '+option[0]+' ↗'}
   }else if(kind==='match'){
    const n=Number(get('count')),vals=Array.from({length:n},(_,i)=>get('v'+i));
    for(let i=2;i<4;i++){field('v'+i).parentElement.hidden=n<4;field('v'+i).disabled=n<4}
    if(!get('ideal')||vals.some(x=>!x))throw Error('Enter the nominal value and '+n+' readings in '+get('unit')+'.');
    const {percent,within,inside}=matching(get('ideal'),get('spec'),get('limit'),vals);
    const failed=inside.flatMap((v,i)=>v?[]:['0'+(i+1)]);
    reading.textContent='Spread '+(percent&&percent<.0005?'<0.001':percent.toFixed(3))+'%   ·   '+(within?'Within':'Outside')+' match limit   ·   '+
      (failed.length?'Outside part tolerance · bag '+failed.join(', '):'All readings within part tolerance');
   }else{
    const dims=Array.from({length:8},(_,i)=>get('d'+i));
    if(dims.some(v=>v&&(!/^\d{1,4}(?:\.\d{1,3})?$/.test(v)||Number(v)<=0)))throw Error('Use positive dimensions in millimetres.');
    const flags=[];
    if(+dims[0]&&+dims[2]>+dims[0])flags.push('The bushing exceeds the hole diameter.');
    if(+dims[3]&&+dims[3]<=+dims[1])flags.push('No usable thread remains for the fixing hardware.');
    const n=[...dims,get('shaft'),get('knob'),get('details'),get('taper')].filter(Boolean).length;
    reading.textContent=n+' of 12 recorded. '+(flags.join(' ')||'Verify thread, fixing hardware, knob and cavity against the exact drawing.');
   }
  }catch(error){reading.textContent=error.message}
 }
 box.oninput=draw;box.onchange=e=>{
  if(e.target.name==='unit'){for(const k of ['ideal','v0','v1','v2','v3'])field(k).value=''}
  draw();
 };
 for(const b of box.querySelectorAll('[data-code]'))b.onclick=()=>{field('code').value=b.dataset.code;draw()};
 const blank=box.querySelector('[data-blank]');if(blank)blank.onclick=()=>{for(let i=0;i<4;i++)field('v'+i).value='';draw();field('v0').focus()};
 const reset=box.querySelector('[data-reset]');if(reset)reset.onclick=()=>{for(const el of box.querySelectorAll('input,select')){if(el.tagName==='INPUT')el.value=el.defaultValue;else el.selectedIndex=0}draw()};
 draw();addEventListener('pageshow',draw);
}
if($('#paths .g-questions'))atlas()
if($('[data-reading]'))reading();
if($('[data-sheet]'))worksheet($('[data-sheet]'));
for(const b of all('[data-print]')){b.hidden=false;b.onclick=()=>window.print()}
document.documentElement.classList.add('g-ready');
const lab=$('[data-experiment]');
if(lab){
 const start=()=>import('./plot.mjs?v=nightfall-0245').then(m=>m.mount()).catch(()=>{
  lab.replaceChildren(link('Interactive comparison unavailable. Open Signal Forge ↗','/circuit-forge/'));
 });
 const station=lab.closest('[data-station]');
 // Guide labs remain immediate. On the Hub wait for the router to select a
 // station, then mount once, at its visible width, even on direct links.
 if(!station||typeof MutationObserver==='undefined')start();
 else{
  const reveal=()=>{
   if(station.hidden)return;
   observer.disconnect();start();
  };
  const observer=new MutationObserver(reveal);
  const watch=()=>{
   if(!station.hidden)start();
   else observer.observe(station,{attributes:true,attributeFilter:['hidden']});
  };
  if(document.readyState==='complete')watch();
  else addEventListener('DOMContentLoaded',watch,{once:true});
 }
}
