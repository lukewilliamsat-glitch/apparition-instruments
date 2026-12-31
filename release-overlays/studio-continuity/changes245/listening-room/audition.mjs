import {createPlayer} from './strings.mjs?v=245';
import {circuit,sweep,db} from './model.mjs?v=72a&cx=88';
import {jump,pluck,defaults} from '../workshop/bench-model.mjs?v=73a&cx=88';
import {studioTransfer} from './bridge.mjs?v=80a&cx=88';
export function mount(stage){
 const area=stage.closest('.listen72'),art=stage.querySelector('img'),links=stage.querySelectorAll('a'),more=area?.querySelectorAll('.mn-action');
 if(!stage.isConnected||!art||links.length!==2||more?.length!==2||stage.closest('.lr-demo'))return;
 const player=createPlayer(()=>{clear();status.textContent='Audio interrupted. Tap A or B to retry.'}),settings={...defaults},string=2;
 let selected='b',timer,epoch=0,draw=0;
 const host=document.createElement('div'),controls=document.createElement('div');
 host.className='lr-demo';controls.className='lr-desktop-controls';
 controls.innerHTML=`
  <div class="lr-pair" role="group" aria-label="Play the same G string through each circuit">
   <button type="button" data-hear="a"><span aria-hidden="true">▶</span> A · Stock</button>
   <button type="button" data-hear="b"><span aria-hidden="true">▶</span> B · Treble bleed</button>
  </div>
  <label>Volume <input type="range" min="1" max="10" value="7" aria-label="Guitar volume"><output>7</output></label>
  <div class="lr-caption"><span role="status">Start with your sound low.</span>
  <button type="button" data-lr-response aria-pressed="false">Show response</button></div>`;
 const figure=document.createElement('div');
 figure.className='lr-plot';figure.hidden=true;
 figure.innerHTML=`<svg role="img" aria-label="Modelled voltage gain, 20 Hz to 20 kHz. Gold for stock and white for treble bleed." viewBox="0 0 520 236">
  <g fill="none" stroke="#bca781" stroke-opacity=".28"><path d="M48 19H502V197H48ZM48 48H502M48 98H502M48 147H502M154 19V197M305 19V197M397 19V197M456 19V197"/></g>
  <g fill="#d8c9ae" font-family="system-ui" font-size="15"><text x="10" y="24">dB</text><text x="27" y="53">0</text><text x="5" y="103">−20</text><text x="5" y="152">−40</text><text x="5" y="202">−60</text><text x="42" y="221">20</text><text x="141" y="221">100</text><text x="295" y="221">1k</text><text x="386" y="221">4k</text><text x="449" y="221">20k Hz</text></g>
  <path data-channel="a" fill="none" stroke="#f0c178" stroke-width="2.8"/>
  <path data-channel="b" fill="none" stroke="#fff7e8" stroke-width="2.4" stroke-dasharray="7 4"/>
 </svg>`;
 const q=s=>controls.querySelector(s),status=q('[role=status]'),plot=q('[data-lr-response]');
 function delta(){
  const d=db(circuit(settings,'b'),4000)-db(circuit(settings,'a'),4000);
  return 'B vs A at 4 kHz · '+(Math.abs(d)<.05?'0.0':(d>0?'+':'')+d.toFixed(1))+' dB';
 }
 function lines(){
  if(figure.hidden)return;
  for(const side of ['a','b']){
   const curve=sweep(circuit(settings,side)).map(({frequency,current},index)=>{
    const x=48+454*Math.log10(frequency/20)/3,y=19+(12-Math.max(-60,Math.min(12,current)))*178/72;
    return (index?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
   }).join('');
   figure.querySelector('[data-channel='+side+']').setAttribute('d',curve);
  }
 }
 function routes(){
  links[0].href=jump(settings,string,'a').room;links[1].href=jump(settings,string,'b').room;
  const url=jump(settings,string,selected);
  more[0].href=url.room;more[1].href=studioTransfer(url.bench.slice(url.bench.indexOf('#'))).href;
 }
 function clear(){
  clearTimeout(timer);epoch++;player.stop();delete host.dataset.playing;
  for(const b of controls.querySelectorAll('[data-hear]'))b.firstElementChild.textContent='▶';
 }
 function stop(){clear();status.textContent=delta()}
 async function play(side){
  if(host.dataset.playing===side){stop();return}
  clear();const task=epoch;selected=side;routes();
  const {hz,response,label,octave}=pluck(settings,string,side);
  try{
   host.dataset.playing=side;
   q('[data-hear='+side+']').firstElementChild.textContent='■';
   status.textContent=side.toUpperCase()+' · '+label+octave+'  /  '+delta();
   timer=setTimeout(()=>{if(task===epoch){stop();status.textContent='Tap again to start audio.'}},4500);
   if(!await player.play({hz,response})||task!==epoch)return;
   clearTimeout(timer);timer=setTimeout(stop,2520);
  }catch{if(task===epoch){clear();status.textContent='No audio here. Try the response graph.'}}
 }
 for(const b of controls.querySelectorAll('[data-hear]'))b.onclick=()=>play(b.dataset.hear);
 q('input').oninput=e=>{
  settings.volume=Number(e.target.value);q('output').textContent=String(settings.volume);
  stop();routes();cancelAnimationFrame(draw);draw=requestAnimationFrame(lines);
 };
 plot.onclick=()=>{
  figure.hidden=!figure.hidden;stage.hidden=!figure.hidden;
  plot.textContent=figure.hidden?'Show response':'Show artwork';
  plot.setAttribute('aria-pressed',String(!figure.hidden));lines();status.textContent=delta();
 };
 stage.before(host);host.append(stage,figure,controls);routes();
 window.addEventListener('pagehide',event=>{stop();if(!event.persisted)player.dispose()});
 document.addEventListener('freeze',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
}
