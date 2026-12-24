// Share Engineering's topology checks, selector contacts and voltage solver.
import {compareChannels} from "./channels.mjs?v=sf3";
import {modelFor,frequency,sweep,dbFloor} from '../architect-830ca0e6a1bc7aa7/analysis.mjs';

export function analyse(circuit){
 try{
  const model=modelFor(circuit);
  if(!model.ok)return {reason:model.reason};
  const samples=sweep(model);
  if(!samples.every(Number.isFinite))throw Error();
  return {samples,paired:Object.keys(model.channels).length===2};
 }catch{return {reason:'No validated response for this selection.'};}
}
const db=n=>n<=dbFloor?'Below floor':(n>0?'+':'')+n.toFixed(1)+' dB';
const hz=n=>n<1000?Math.round(n)+' Hz':+(n/1000).toFixed(2)+' kHz';
const title=s=>s[0].toUpperCase()+s.slice(1);
export function mountResponse(el,{getInstrument,apply,jump}){
 el.innerHTML=`<header class="sf-line"><h3>Output response</h3><div>
 <button data-pin>Pin A</button><button data-recall hidden>Recall A</button>
 </div></header>
 <p data-restriction></p>
 <div data-plot>
 <div class="sf-panels"></div>
 <div class="sf-probe"><output></output><input type="range" min="0" max="300" step="1" value="170" aria-label="Inspect model frequency">
 </div>
 <div class="sf-reading"><span data-selected></span><span data-a></span><span data-b></span><span data-gap></span><span data-balance></span></div>
 <p data-limits></p></div><p data-memory></p>`;
 const q=s=>el.querySelector(s),pin=q('[data-pin]'),recall=q('[data-recall]'),range=q('input');
 let a,live,position,signature='',plots=[];
 function panel(channel){
  const box=document.createElement('div'),id='sf-fade-'+channel;
  box.className='sf-channel';box.dataset.channel=channel;
  box.innerHTML=`<div class="sf-line"><strong>${title(channel)}</strong><output></output></div>
   <div class="sf-trace">
    <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e6b65b" stop-opacity=".29"/><stop offset="1" stop-color="#e6b65b" stop-opacity=".01"/></linearGradient></defs>
    <path fill="url(#${id})" data-shade/>
    <path class="sf-datum" stroke-dasharray="3 5" stroke="#a19478"/>
    <path class="sf-now" fill="none" stroke="#f4c675" stroke-width="2.5"/>
    <path class="sf-frozen" fill="none" stroke-dasharray="5 4" stroke="#9ed5c6" stroke-width="2"/>
    <path class="sf-mix" fill="none" stroke-dasharray="9 5" stroke="#f8f4e5" stroke-width="1.8"/>
    </svg>
    <i data-cursor></i><span class="sf-zero">0 dB</span><span data-unavailable></span>
   </div>
   <div class="sf-axis"><span>20 Hz</span><span>200</span><span>2k</span><span>20 kHz</span></div>`;
  q('.sf-panels').append(box);
  const get=s=>box.querySelector(s),trace=get('.sf-trace');
  function move(e){
   const r=trace.getBoundingClientRect();
   if(!r.width)return;
   range.value=Math.round(300*(e.clientX-r.left)/r.width);inspect();
  }
  trace.onpointerdown=e=>{
   if(e.button!==0)return;
   trace.setPointerCapture(e.pointerId);move(e);
  };
  trace.onpointermove=e=>{if(trace.hasPointerCapture(e.pointerId)||e.pointerType==='mouse')move(e);};
  return {box,get,channel};
 }
 function inspect(){
  const k=+range.value,f=hz(frequency(k)),x=a?.samples[k],y=live.samples?.[k],readings=[];
  const difference=a&&Math.min(x,y)>dbFloor?db(y-x):'';
  jump.querySelector('b').textContent=f+(live.samples?' · '+db(y):'');
  q('.sf-probe output').textContent=f;
  for(const {get,channel} of plots){
   const point=live.channels[channel].samples?.[k];
   const cursor=get('[data-cursor]');
   cursor.hidden=point===undefined;
   if(!cursor.hidden){
    cursor.style.left=k/3+'%';
    cursor.style.top=position(point)+'%';
    readings.push(channel+' '+db(point));
   }
   get('output').textContent=cursor.hidden?'':db(point);
  }
  q('[data-selected]').textContent=live.samples?(live.paired?'Combined output':title(live.selected[0])+' output'):'';
  q('[data-a]').textContent=a?'A  '+db(x):'';
  q('[data-b]').textContent=live.samples?(a?'B  ':'')+db(y):'';
  q('[data-gap]').textContent=difference?'Δ '+difference:'';
  const neck=live.channels.neck?.samples?.[k],bridge=live.channels.bridge?.samples?.[k];
  const differenceNB=bridge-neck;
  const balance=Math.min(neck,bridge)>dbFloor?(Math.abs(differenceNB)<.05?'Neck and bridge match here':'Bridge '+db(differenceNB)+' vs neck'):'';
  q('[data-balance]').textContent=balance;
  range.setAttribute('aria-valuetext',[f,...readings,...(live.paired?['combined '+db(y)]:[]),balance].filter(Boolean).join(', '));
 }
 function paint(){
  const ids=Object.keys(live.channels);
  const lines=Object.values(live.channels).flatMap(x=>x.samples||[]);
  jump.hidden=!lines.length;
  pin.title=a?'Remove the pinned curves':'Keep this response while editing the circuit';
  pin.disabled=!live.samples&&!a;
  pin.textContent=a?'Clear A':'Pin A to compare';
  recall.hidden=!a;
  q('[data-memory]').textContent=a?'A  ·  '+a.name+'   /   Dashed green shows each pinned pickup.':'';
  q('[data-plot]').hidden=!lines.length;
  q('[data-restriction]').textContent=live.reason||'';
  if(!lines.length)return;
  if(signature!==ids.join()){
   signature=ids.join();q('.sf-panels').replaceChildren();plots=ids.map(panel);
  }
  const all=lines.concat(live.samples||[],a?.samples||[],a?Object.values(a.channels).flatMap(c=>c.samples||[]):[]);
  const min=Math.min(-30,Math.floor(Math.min(...all)/10)*10),max=Math.max(10,Math.ceil(Math.max(...all)/10)*10);
  position=n=>4+92*(max-n)/(max-min);
  const path=line=>line?'M'+line.map((n,i)=>2*i+','+position(n).toFixed(2)).join('L'):'';
  for(const {box,get,channel} of plots){
   const {samples,reason}=live.channels[channel],d=path(samples);
   const active=live.selected.includes(channel);
   box.dataset.active=String(active);
   get('.sf-now').setAttribute('d',d);
   get('[data-shade]').setAttribute('d',d?d+'L600,100L0,100Z':'');
   get('.sf-frozen').setAttribute('d',samples?path(a?.channels[channel]?.samples):'');
   get('.sf-mix').setAttribute('d',live.paired&&active?path(live.samples):'');
   get('.sf-datum').setAttribute('d','M0,'+position(0)+'H600');
   get('.sf-zero').style.top=position(0)+'%';
   get('[data-unavailable]').textContent=reason||'';
  }
  q('[data-limits]').textContent='Gold shows each pickup alone, on the same scale.'+(live.paired?' White dashes show the combined output with equal, in-phase sources.':'')+' Drag a curve to inspect all positions.';
  inspect();
 }
 range.oninput=inspect;
 pin.onclick=()=>{
  if(a)a=null;
  else if(live.samples)a={...live,instrument:getInstrument()};
  paint();
 };
 recall.onclick=()=>{if(a)apply(structuredClone(a.instrument));};
 return {update(circuit,name){live={...compareChannels(circuit.state.instrument||getInstrument()),name};paint();}};
}
