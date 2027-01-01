import {study,frequency,inspect,playback,splitModes} from './tone-model.mjs?v=74a';
import {pitch} from '../../listening-room/model.mjs?v=72a&cx=88';
import {listenInRoom} from './launch.mjs?v=79a&cx=88';
import {createPlayer} from '../../listening-room/strings.mjs?v=245';

const db=v=>v==null?'—':v<=-100?'Muted':(v>.049?'+':'')+(Math.abs(v)<.05?0:v).toFixed(1)+' dB';
const hz=v=>v>=1000?Number((v/1000).toFixed(2))+' kHz':Math.round(v)+' Hz';

const dot=id=>'<i data-point="'+id+'"></i>';
const axis=(x,title)=>'<span style="left:'+x+'%">'+title+'</span>';
const side=id=>'<button type="button" class="t74-play" data-sound="'+id+'"><span><svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16"><path fill="currentColor" d="M1 1L13 8 1 15Z"/></svg>Play '+id.toUpperCase()+'</span><b></b></button>';
const markup=`
<header class="t74-banner">
 <h2>Tone <em>Explorer.</em></h2>
 <p>Pick a string. Play the same note through each circuit, then drag across the graph to compare their output.</p>
</header>
<p role="status" class="t74-error" hidden></p>
<div class="t74-wrap" hidden>
 <div class="t74-main">
  <div class="t74-chart">
   <div class="t74-rail"><span data-kind="a">A &nbsp; Reference</span><span data-kind="b">B &nbsp; Your setup</span></div>
   <div class="t74-frame">
    <div class="t74-plot">
     <div class="t74-lines" aria-hidden="true"></div><span class="t74-unit">dB</span>
     <svg viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="t74-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#e9b870" stop-opacity=".25"/><stop offset="1" stop-color="#e9b870" stop-opacity=".015"/></linearGradient></defs>
      <path data-fill fill="url(#t74-fill)" />
      <path data-curve="b" vector-effect="non-scaling-stroke" fill="none" stroke="#efc481" stroke-width="2.5"/>
      <path data-curve="a" vector-effect="non-scaling-stroke" fill="none" stroke="#97d9cd" stroke-dasharray="6 5" stroke-width="2"/>
     </svg>
     <div class="t74-cursor">${dot('b')}${dot('a')}</div>
     <input type="range" aria-label="Compare circuit levels at a frequency" min="0" max="300" step="1" value="218">
    </div>
    <div class="t74-axis" aria-hidden="true">${axis(0,'20 Hz')}${axis(33.333,'200')}${axis(66.666,'2k')}${axis(100,'20 kHz')}</div>
   </div>
   <div class="t74-meters">
    <span>Frequency<b data-value="freq"></b></span>
    <span>A<b data-value="a"></b></span>
    <span>B<b data-value="b"></b></span>
    <span>B − A<b data-value="delta"></b></span>
   </div>
   <p class="t74-note"></p>
  </div>
  <div class="t74-deck">
   <div class="t74-rail"><strong data-note></strong><button type="button" data-stop aria-label="Stop note"><i></i> Stop</button></div>
   <div class="t74-pick" role="group" aria-label="Choose an open string">${[6,5,4,3,2,1].map(n=>'<button type="button" data-key="'+(n-1)+'"><small>'+n+'</small><b></b></button>').join('')}</div>
   <div class="t74-plays">${side('a')}${side('b')}</div>
   <div class="t74-rail"><p role="status" data-status></p><button type="button" data-pin>Pin B as A</button></div>
   <button type="button" aria-haspopup="dialog" class="t74-loop"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4"/></svg>Compare with a riff</button>
   <div class="t74-split" hidden><label>PRS split experiment<select aria-label="PRS split experiment">${Object.entries(splitModes).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label>
    <p data-experiment></p>
   </div>
  </div>
 </div>
 <details class="t74-details">
  <summary>Compare specifications</summary>
  <p data-info="a"></p><p data-info="b"></p>
  <p data-method></p>
 </details>
 <details class="t74-details br-bench">
  <summary>Pickup bench · compare a measured sweep</summary>
  <div class="br-sheet"><p role="status">Opening pickup bench…</p></div>
 </details>
</div>`;

export function mountTone(host){
 const el=document.createElement('div'),listeners=new AbortController(),player=createPlayer(()=>stop('Audio interrupted. Tap A or B to play again.'));
 const listen=(node,type,fn)=>node.addEventListener(type,fn,{signal:listeners.signal});
 el.className='t74';el.innerHTML=markup;
 host.append(el);
 const q=s=>el.querySelector(s),all=s=>Array.from(el.querySelectorAll(s));
 const dial=q('input'),pin=q('[data-pin]'),trial=q('select'),status=q('[data-status]');
 let input,signature='',tuning='standard',index=5,pinned,a,b,dead=false,seq=0,end,timer,y;
 let benchStarted=false,benchAttempt=0;
 const bench=q('.br-bench');
 listen(bench,'toggle',async()=>{
  if(!bench.open||benchStarted||dead)return;
  benchStarted=true;
  const sheet=q('.br-sheet');
  try{
   const {mountSheet}=await (benchAttempt++===0?import('./bench-sheet.mjs?v=247'):import('./bench-sheet.mjs?v=247&retry='+benchAttempt));
   if(!dead)mountSheet(sheet,()=>input);
  }catch{
   benchStarted=false;
   if(!dead)sheet.textContent='Pickup bench could not load. Reopen this section to retry, or reload the page if it still fails.';
  }
 });
 function probe(){
  const k=Number(dial.value);
  if(!a||!b)return;
  const {hz:f,left,right,delta}=inspect(a,b,k);
  q('.t74-cursor').style.left=k/3+'%';
  q('[data-point=a]').style.top=y(left)+'%';
  q('[data-point=b]').style.top=y(right)+'%';
  q('[data-value=freq]').textContent=hz(f);
  q('[data-value=a]').textContent=db(left);
  q('[data-value=b]').textContent=db(right);
  q('[data-value=delta]').textContent=db(delta);
  dial.setAttribute('aria-valuetext',hz(f)+', A '+db(left)+', B '+db(right)+(delta===null?'':', B minus A '+db(delta)));
 }
 function draw(){
  const floor=Math.min(-30,10*Math.floor(Math.min(...a.samples,...b.samples)/10));
  const ceiling=Math.max(10,10*Math.ceil(Math.max(...a.samples,...b.samples)/10));
  y=v=>2+96*(ceiling-v)/(ceiling-floor);
  const paths=curve=>'M'+curve.samples.map((v,k)=>k*2+','+(y(v)*2.2).toFixed(2)).join('L');
  const pb=paths(b);
  q('[data-fill]').setAttribute('d',pb+'L600,220H0Z');
  q('[data-curve=b]').setAttribute('d',pb);
  q('[data-curve=a]').setAttribute('d',paths(a));
  const lines=[];
  for(let v=ceiling;v>=floor;v-=floor<=-60?20:10)lines.push('<i style="top:'+y(v)+'%"><span>'+(v>0?'+':'')+v+'</span></i>');
  q('.t74-lines').innerHTML=lines.join('');
  probe();
 }
 function note(){
  const n=pitch(tuning,index);
  q('[data-note]').textContent=n.label+n.octave+' · '+n.hz.toFixed(1)+' Hz';
  for(const button of all('[data-key]')){
   const i=+button.dataset.key,str=pitch(tuning,i);
   button.setAttribute('aria-pressed',String(i===index));
   button.setAttribute('aria-label','String '+(i+1)+', '+str.label+str.octave);
   button.querySelector('b').textContent=str.label;
  }
 }
 function stop(message='Start with your sound low.'){
  seq++;clearTimeout(end);clearTimeout(timer);end=timer=0;player.stop();
  for(const btn of all('[data-sound]'))btn.classList.remove('t74-on');
  status.textContent=message;
 }
 async function play(id){
  if(dead||!a||!b)return;
  const curve=id==='a'?a:b;
  if(curve.silent){stop('Muted. Turn up the volume.');return;}
  const n=pitch(tuning,index);
  clearTimeout(timer);clearTimeout(end);
  const ticket=++seq;
  timer=setTimeout(()=>{if(ticket===seq)status.textContent='Check your audio settings.'},1400);
  try{
   const played=await player.play({hz:n.hz,response:playback(a,b,curve)});
   if(ticket!==seq)return;
   clearTimeout(timer);
   if(!played){stop('Audio unavailable. Try again.');return;}
   for(const btn of all('[data-sound]'))btn.classList.toggle('t74-on',id===btn.dataset.sound);
   status.textContent='Playing '+id.toUpperCase()+' · '+n.label+n.octave;
   end=setTimeout(()=>{if(ticket===seq)stop('Ready to play.')},2550);
  }catch{
   if(ticket===seq)stop('Audio unavailable on this device.');
  }
 }
 function render(){
  if(dead)return;
  stop();
  const box=q('.t74-wrap'),error=q('.t74-error');
  try{
   const lab=study(input,trial.value);
   a=pinned||lab.a;b=lab.b;
   note();draw();
   pin.textContent=pinned?'Unpin A':'Pin B as A';
   q('[data-kind=a]').textContent=pinned?(pinned.project?'A  Saved circuit':pinned.mode?'A  Pinned estimate':'A  Pinned'):'A  Reference';
   q('[data-kind=b]').textContent=b.mode?'B  Estimate':'B  Your setup';
   q('[data-sound=a] b').textContent=a.name;
   q('[data-sound=b] b').textContent=b.name;
   for(const [id,c] of [['a',a],['b',b]]){
    q('[data-info='+id+']').textContent=id.toUpperCase()+' · '+c.name+' · '+c.info;
    q('[data-sound='+id+']').setAttribute('aria-label','Play '+id.toUpperCase()+', '+c.name+(c.mode?', '+c.mode:''));
   }
   q('.t74-split').hidden=!lab.available;
   q('[data-experiment]').textContent=b.mode?
    (trial.value==='asBuilt'?b.mode+'. The project keeps its specified split.':'This estimate only affects listening and the graph. Saved setups, diagrams and parts stay as wired.'):
    'Try a resistor across one coil of each pickup. The experiment stays here.';
   const same=a.samples.every((x,k)=>Math.abs(x-b.samples[k])<.05);
   const delta=b.samples.map((x,k)=>x-a.samples[k]);
   const best=delta.reduce((p,x,k)=>Math.abs(x)>Math.abs(delta[p])?k:p,0);
   const tip=a.silent||b.silent?(b.silent?'B is muted. Check the active volume controls.':'A is muted. Unpin it or turn up the volume.'):
    same?(pinned?'The curves match. Change a pickup or a control above.':'The curves match. Try another pickup voice, or roll back the volume with a treble bleed.') :
    'Largest change at '+hz(frequency(best))+' · B is '+Math.abs(delta[best]).toFixed(1)+' dB '+(delta[best]>0?'above':'below')+' A.';
   q('.t74-note').textContent=tip;
   q('[data-method]').textContent=(pinned?'A keeps your pinned circuit until you unpin it or leave.':'A uses standard pickups, modern wiring and typical pots and caps for this layout, with your dial positions and no bleed.')+
    ' Both use the selected tuning. The graph shows voltage gain from 20 Hz to 20 kHz. These notes illustrate electrical differences using the same string model. Actual pickups, string position and amplifiers vary.'+
    (a.paired||b.paired?' Paired pickups use equal, in-phase sources.':'')+
    (a.mode||b.mode?' Split estimates assume equal coils, coupling 0.15 and unchanged terminal capacitance. The resistor value applies to each selected pickup.':'');
   box.hidden=false;error.hidden=true;
  }catch{
   a=b=null;box.hidden=true;error.hidden=false;
   error.textContent='This position has no supported response. Switch to full coils or choose a standard layout to compare.';
  }
 }
 function update(instrument,next='standard'){
  if(dead)return;
  const key=JSON.stringify([instrument?.family,instrument?.reference,instrument?.selector?.selection,instrument?.switching,instrument?.pickups?.map(p=>p.coilAccess)]);
  if(key!==signature)trial.value='asBuilt';
  signature=key;input=instrument;tuning=next;
  render();
 }
 listen(q('.t74-loop'),'click',()=>{
  if(a&&b&&!dead)listenInRoom(q('.t74-loop'),{instrument:input,tuning,experiment:trial.value,pinned},()=>stop());
 });
 listen(pin,'click',()=>{pinned=pinned?null:b;render()});
 listen(trial,'change',render);
 listen(dial,'input',probe);
 for(const key of all('[data-key]'))listen(key,'click',()=>{stop();index=Number(key.dataset.key);note()});
 for(const btn of all('[data-sound]'))listen(btn,'click',()=>play(btn.dataset.sound));
 listen(q('[data-stop]'),'click',()=>stop('Stopped.'));
 listen(document,'keydown',e=>{if(e.key==='Escape'&&(timer||end))stop('Stopped.')});
 listen(document,'freeze',()=>stop());
 listen(document,'visibilitychange',()=>{if(document.hidden)stop()});
 listen(window,'pagehide',e=>{stop();if(!e.persisted)destroy()});
 function destroy(){
  if(dead)return;
  dead=true;stop();listeners.abort();el.remove();player.dispose().catch(()=>{});
 }
 // A component edit keeps any existing A pin, but B must follow the actual circuit.
 function pinSaved(instrument){
  const ref=study(instrument,'asBuilt').b;
  study(input,'asBuilt');
  trial.value='asBuilt';pinned={...ref,project:true};render();
 }
 return {update,destroy,stop,pinSaved,asWired(){trial.value='asBuilt';render()}};
}
