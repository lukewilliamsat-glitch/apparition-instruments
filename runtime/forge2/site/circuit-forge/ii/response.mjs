// Share Engineering's topology checks, selector contacts and voltage solver.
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
export function mountResponse(el,{getInstrument,apply,jump}){
 el.innerHTML=`<header class="sf-line"><h3>Output response</h3><div>
 <button data-pin>Pin A</button><button data-recall hidden>Recall A</button>
 </div></header>
 <p data-restriction></p>
 <div data-plot>
 <div class="sf-probe">
 <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="sf-fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e6b65b" stop-opacity=".28"/><stop offset="1" stop-color="#e6b65b" stop-opacity=".01"/></linearGradient></defs>
 <path fill="url(#sf-fade)" data-shade/>
 <path class="sf-datum" stroke-dasharray="3 5" stroke="#a19478"/>
 <path class="sf-frozen" fill="none" stroke-dasharray="6 4" stroke="#92ceb9" stroke-width="2"/>
 <path class="sf-now" fill="none" stroke="#f4c675" stroke-width="2.5"/>
 </svg>
 <span data-cursor></span><span class="sf-zero">0 dB</span>
 <input type="range" min="0" max="300" step="1" value="170" aria-label="Inspect model frequency">
 </div>
 <div class="sf-axis"><span>20 Hz</span><span>200</span><span>2k</span><span>20 kHz</span></div>
 <div class="sf-reading"><b></b><span data-a></span><span data-b></span><span data-gap></span></div>
 <p data-limits></p></div><p data-memory></p>`;
 const q=s=>el.querySelector(s),pin=q('[data-pin]'),recall=q('[data-recall]'),range=q('input');
 let a,live,position;
 function inspect(){
  if(!live.samples)return;
  const k=+range.value,f=hz(frequency(k)),x=a?.samples[k],y=live.samples[k];
  const difference=a&&Math.min(x,y)>dbFloor?db(y-x):'';
  jump.querySelector('b').textContent=f+' · '+db(y);
  q('[data-cursor]').style.left=k/3+'%';
  q('[data-cursor]').style.top=position(y)+'%';
  q('.sf-reading b').textContent=f;
  q('[data-a]').textContent=a?'A  '+db(x):'';
  q('[data-b]').textContent=(a?'B  ':'')+db(y);
  q('[data-gap]').textContent=difference?'Δ '+difference:'';
  range.setAttribute('aria-valuetext',f+', '+(a?'A '+db(x)+', B ':'')+db(y));
 }
 function paint(){
  jump.hidden=!live.samples;
  pin.title=a?'Remove the pinned curve':'Keep this response while editing the circuit';
  pin.disabled=!live.samples&&!a;
  pin.textContent=a?'Clear A':'Pin A to compare';
  recall.hidden=!a;
  q('[data-memory]').textContent=a?'A  ·  '+a.name:'';
  q('[data-plot]').hidden=!live.samples;
  q('[data-restriction]').textContent=live.reason||'';
  if(!live.samples)return;
  const all=live.samples.concat(a?.samples||[]);
  const min=Math.min(-30,Math.floor(Math.min(...all)/10)*10),max=Math.max(10,Math.ceil(Math.max(...all)/10)*10);
  position=n=>4+92*(max-n)/(max-min);
  const path=line=>'M'+line.map((n,i)=>2*i+','+position(n).toFixed(2)).join('L');
  const d=path(live.samples);
  q('.sf-now').setAttribute('d',d);
  q('[data-shade]').setAttribute('d',d+'L600,100L0,100Z');
  q('.sf-frozen').setAttribute('d',a?path(a.samples):'');
  q('.sf-datum').setAttribute('d','M0,'+position(0)+'H600');
  q('.sf-zero').style.top=position(0)+'%';
  q('[data-limits]').textContent='Modelled voltage · '+(live.paired||a?.paired?'Equal, in-phase pickup sources. ':'')+'Slide across the graph to inspect.';
  inspect();
 }
 range.oninput=inspect;
 pin.onclick=()=>{
  if(a)a=null;
  else if(live.samples)a={...live,instrument:getInstrument()};
  paint();
 };
 recall.onclick=()=>{if(a)apply(structuredClone(a.instrument));};
 return {update(circuit,name){live={...analyse(circuit),name};paint();}};
}
