import {frequencyResponse,responseAt,magnitudeDB} from '../electronics/response/engine.mjs?build=sentinel77a-c1';
import {labState} from './numbers.mjs?v=grimoire-c1f2e23110e0fe03';
import {trials} from './trials.mjs?v=grimoire-c1f2e23110e0fe03';
const $=q=>document.getElementById(q),db=v=>v.toFixed(2)+' dB';
const hz=v=>v>=1000?v/1000+'k':v;
function shelf(key){
 const row=$('g-shelf'),groups={
  bleed:['Parallel RC · 1 nF + 150 kΩ',[['Duncan-style kit','/products/bleed-duncan/'],['Orange Drop kit','/products/bleed-premium/']]],
  caps:['Compare the physical parts',[['22 nF · CDE 225P','/products/cde-022/'],['47 nF · CDE 225P','/products/cde-047/']]],
  pots:['Check shaft, taper and mounting depth',[['Pot fit worksheet','/luthier-hub/will-a-replacement-guitar-pot-fit/'],['Browse potentiometers','/components/potentiometers/']]]
 };
 const group=groups[key];row.hidden=!group;row.replaceChildren();
 if(!group)return;
 const heading=document.createElement('strong');heading.textContent=group[0];row.append(heading);
 for(const [name,url] of group[1]){
  const a=document.createElement('a');a.href=url;a.textContent=name+' ↗';row.append(a);
 }
}
export function mount(){
 const section=document.querySelector('[data-experiment]'),choice=$('g-preset'),knob=$('g-knob'),probe=$('g-probe'),graph=$('g-graph');
 const current=()=>trials[choice.value];
 function render(){
  const t=current(),pos=Number(knob.value),target=Number(probe.value),line=labState(t,0,pos),other=labState(t,1,pos);
  const states=[line.state,other.state],samples=states.map(x=>frequencyResponse(x,181));
  const compact=graph.clientWidth<480,w=compact?358:680,h=compact?235:300,pad=compact?35:45;
  const values=samples.flatMap(a=>a.map(x=>x.current)),min=10*Math.floor(Math.min(-20,...values)/10),max=10*Math.ceil(Math.max(5,...values)/10);
  const x=v=>pad+Math.log10(v/20)/3*(w-pad-20),y=d=>12+(max-d)/(max-min)*(h-44);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  function add(tag,attrs,text){
   const el=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
   if(text!==undefined)el.textContent=text;svg.append(el);return el;
  }
  svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('role','img');
  svg.setAttribute('aria-label',t.title+'. Voltage gain in decibels from 20 Hz to 20 kHz. Read values below using the frequency selector.');
  const font={'text-anchor':'middle',fill:'#cfbf9f','font-size':compact?11:13,'font-family':'monospace'};
  for(let n=min;n<=max;n+=10){
   add('path',{d:'M'+pad+' '+y(n)+'H'+(w-20),stroke:n===0?'#938368':'#474336'});
   add('text',{...font,x:pad-9,y:y(n)+4,'text-anchor':'end'},n);
  }
  for(const f of compact?[20,100,500,2000,10000,20000]:[20,50,100,250,500,1000,2000,4000,8000,20000]){
   add('path',{d:'M'+x(f)+' 12V'+(h-32),stroke:'#474336'});
   add('text',{...font,x:x(f),y:h-10},hz(f));
  }
  add('path',{d:'M'+x(target)+' 12V'+(h-32),stroke:'#fff9','stroke-dasharray':'3 4'});
  const out=$('g-readout'),rows=[];
  samples.forEach((wave,i)=>{
   const color=i?'#ffc56e':'#8cd4cb',letter=i?'B':'A',value=magnitudeDB(responseAt(states[i],target));
   const d=wave.map((s,j)=>(j?'L':'M')+x(s.frequency).toFixed(2)+' '+y(s.current).toFixed(2)).join('');
   add('path',{d,stroke:color,'stroke-width':2.6,'stroke-dasharray':i?'7 4':'none',fill:'none'});
   add('circle',{cx:x(target),cy:y(value),r:i?3.5:6,fill:color,stroke:'#171712','stroke-width':1});
   const row=document.createElement('div'),b=document.createElement('b');
   row.append(letter+' · '+t.labels[i]);b.textContent=db(value);row.append(b);rows.push(row);
  });
  graph.replaceChildren(svg);out.replaceChildren(...rows);
  $('g-a').href=line.url;$('g-b').href=other.url;
  $('g-role').textContent=t.knob==='tone'?'Tone':'Volume';$('g-setting').value=pos+' / 10';
  $('g-tip').textContent=t.tip;$('g-lab-title').textContent=t.title;
  $('g-study').href=t.guide;$('g-study').hidden=location.pathname===t.guide;
  const a=line.state,b=other.state;
  const pair=(k,unit)=>(a[k]===b[k]?a[k]:a[k]+' / '+b[k])+' '+unit;
  $('g-assumptions').textContent='Gain (dB)  /  Frequency (Hz)   ·   A solid, B dashed. Generic humbucker · '+a.pickupR+' kΩ, '+a.pickupL+' H, '+a.pickupC+' pF. Volume '+pair('volumePot','kΩ')+' at '+a.volume+', tone '+a.tonePot+' kΩ at '+a.tonePosition+', cap '+pair('toneCap','nF')+', cable '+pair('cableC','pF')+', input '+a.loadR+' MΩ.';
 }
 function load(key,update){
  choice.value=Object.hasOwn(trials,key)?key:section.dataset.experiment;knob.value=current().start;probe.value='4000';shelf(choice.value);render();
  if(update){
   const url=new URL(location.href);url.searchParams.set('study',choice.value);url.hash='compare';
   try{history.replaceState(history.state,'',url)}catch{}
  }
 }
 choice.onchange=()=>load(choice.value,true);knob.oninput=probe.onchange=render;$('g-reset-lab').onclick=()=>load(choice.value,false);
 for(const a of document.querySelectorAll('.g-try')){
  const study=new URL(a.href).searchParams.get('study');
  if(study)a.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   e.preventDefault();load(study,true);section.scrollIntoView({block:'start'});choice.focus({preventScroll:true});
  });
 }
 load(new URL(location.href).searchParams.get('study'),false);
 let width=graph.clientWidth;
 if('ResizeObserver'in window)new ResizeObserver(()=>{if(width!==graph.clientWidth){width=graph.clientWidth;render()}}).observe(graph);
 addEventListener('pageshow',render);
}
