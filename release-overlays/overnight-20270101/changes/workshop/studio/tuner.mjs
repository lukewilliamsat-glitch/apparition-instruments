import {rigQuery} from './state.mjs?v=77a&cx=88';
import {detect,frequency,nearest,cents} from './pitch.mjs?v=84a';
import {tunings} from './tension.mjs?v=83a&cx=88';

const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
const precision=n=>((n>0.049?'+':'')+(Math.abs(n)<.05?0:n).toFixed(1))+' ¢';
const pretty=note=>note.replace('#','♯').replace('b','♭');
const octave=note=>note.slice(0,-1)+(Number(note.slice(-1))+1);
const dial=`<svg viewBox="0 0 340 112" aria-hidden="true" class="tn-scale">
 <path fill="none" d="M17 88Q170 -31 323 88" stroke="#e9c485" stroke-width="1" opacity=".48"/>
 <path fill="#8fe9ca" opacity=".14" d="M160 27H180L170 114Z"/>
 ${Array.from({length:41},(_,i)=>{
  const x=(i-20)/20,y=30+59*x*x,h=i%4?6:i===20?21:13;
  return `<path stroke="${i===20?'#a1f1d2':'#edcf99'}" stroke-width="${i%4?1:2}" d="M${170+x*153} ${y}l${-x*h*.72} ${h}" opacity="${i%4?.56:1}"/>`
 }).join('')}
 <g fill="#dccdb3" text-anchor="middle" font-size="13" font-family="monospace">
 <text x="18" y="73">−50</text><text x="86" y="33">−25</text><text x="170" y="18" fill="#a1f1d2">0</text><text x="254" y="33">+25</text><text x="322" y="73">+50</text></g>
 <path id="tn-needle" d="M170 23L173 111H167Z" fill="currentColor"/>
 <circle cx="170" cy="110" r="6" fill="currentColor"/>
 </svg>`;
const markup=`<div class="tn-head"><div><span class="tn-key">Pitch &amp; intonation</span><h2>Guitar <em>tuner.</em></h2></div>
 <div class="rt-links"><a id="tn-board" target="_blank" rel="noopener" href="/workshop/fretboard/">Fretboard Explorer <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 14 14 2M3 2h11v11"/></svg></a>
 <a id="tn-practise" target="_blank" rel="noopener" href="/workshop/fretboard/#practice">Practise <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 14 14 2M3 2h11v11"/></svg></a>
 <a href="#setup-lab">Setup Lab →</a></div></div>
 <div class="tn-frame">
  <div class="tn-bank">
   <div class="tn-fields">
    <label>Tuning<select id="tn-tuning">${tunings.map(t=>`<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
    <label>A4 · Hz<select id="tn-a4">${Array.from({length:21},(_,i)=>`<option ${i===10?'selected':''}>${430+i}</option>`).join('')}</select></label>
   </div>
   <div class="tn-controls" role="group" aria-label="Listening mode">
    <button id="tn-auto">Auto</button><button id="tn-chromatic">Chromatic</button><button id="tn-intonate">Intonation</button>
   </div>
   <div id="tn-strings" role="group" aria-label="Lock to a string">${Array.from({length:6},(_,i)=>`<button data-string="${6-i}"><small>${6-i}</small><b></b></button>`).join('')}</div>
   <p id="tn-help"></p>
   <button id="tn-from-b">Use setup B</button>
  </div>
  <div class="tn-scope">
   <div class="tn-face">
    <div id="tn-target" class="tn-key"></div>${dial}
    <div class="tn-numbers"><span id="tn-hz"></span><strong id="tn-note"></strong><span id="tn-error"></span></div>
    <div id="tn-advice" class="tn-key"></div>
   </div>
   <div class="tn-actions"><button id="tn-start">Start microphone</button><button id="tn-play"></button></div>
   <p id="tn-status" role="status"></p>
   <div id="tn-pair" hidden>
    <div class="tn-actions"><button id="tn-harmonic" disabled>1 · Harmonic</button><button id="tn-fretted" disabled>2 · Fretted</button></div>
    <div class="tn-results"><span>Fretted − harmonic</span><output id="tn-delta">—</output></div>
    <button id="tn-transfer" disabled>Send to Setup Lab</button>
    <p id="tn-message" role="status"></p>
   </div>
  </div>
 </div>
 <details class="tn-guide"><summary>How to tune and check intonation</summary>
 <p><b>Open strings.</b> Choose the tuning. Mute the other strings, pick one gently and let it ring. Auto follows the closest open string. Lock the string if you’re far from pitch. Chromatic finds the nearest note. A4 changes the tuner and reference tone only. Setup Lab estimates use A4 at 440 Hz.</p>
 <p><b>Read the dial.</b> Flat is below the target. Sharp is above it. The dial stops at ±50 cents, but the number shows the full offset. Check the octave and string before tightening. If the reading jumps, mute and pluck again.</p>
 <p><b>12th fret.</b> Tune the open string first. Select Intonation, choose the string, then capture its 12th-fret harmonic. Mute it until the tuner asks for the fretted note. Play the same string fretted at the 12th with normal pressure and capture it. A positive difference means the fretted note is sharp. Repeat to confirm.</p>
 <p><b>On this device.</b> The microphone starts only on request. No audio is stored or sent. Stop it any time or leave this section. Use a quiet room or compare by ear with the three-second reference. Device processing and background noise can affect readings.</p></details>`;

export function mountTuner(host,getLab,getFamily,getGuitar){
 host.innerHTML=markup;
 const q=id=>host.querySelector('#tn-'+id),keys=[...q('strings').children];
 for(const b of host.querySelectorAll('button'))b.type='button';
 const state=()=>getLab()?.target()||null, tuning=()=>tunings.find(t=>t.id===q('tuning').value);
 let mode='auto',locked=0,last=0,base=null,targetKey,context,stream,tone,active='',ticket=0;
 // A held harmonic cannot count twice. Wait for a brief drop in input level.
 let waitingForMute=false,quietFrames=0,lastRms=0,quietBelow=0;
 let lastFrame=-Infinity,lastTarget=null;
 const expired=()=>performance.now()-lastFrame>330;
 let stable=null,frames=[],harmonic=null,fretted=null,confirm=null,ignoreUntil=0,interval,timeout;
 const status=s=>{if(q('status').textContent!==s)q('status').textContent=s};
 const notes=()=>tuning().notes;
 const open=i=>frequency(notes()[i],+q('a4').value);
 const listening=()=>active==='mic';
 const touchAudio=()=>{
  q('start').textContent=listening()?'Stop microphone':active==='pending'?'Cancel request':'Start microphone';
  q('start').classList.toggle('tn-on',listening());
  q('play').textContent=tone?'Stop tone':'Play '+pretty(mode==='pair'?octave(notes()[locked]):notes()[last]);
  pressed(q('play'),!!tone);
 };
 function result(){
  const paired=mode==='pair';
  q('pair').hidden=!paired;
  if(!paired)return;
  const valid=stable!=null&&listening()&&!waitingForMute;
  q('harmonic').disabled=!valid;
  q('fretted').disabled=harmonic===null||!valid;
  q('harmonic').textContent=harmonic===null?'1 · Harmonic':'1 · '+precision(harmonic);
  q('fretted').textContent=fretted===null?'2 · Fretted':'2 · '+precision(fretted);
  q('harmonic').setAttribute('aria-label','Capture 12th-fret harmonic'+(harmonic===null?'':', '+precision(harmonic)));
  q('fretted').setAttribute('aria-label','Capture 12th-fret fretted note'+(fretted===null?'':', '+precision(fretted)));
  const delta=fretted===null?null:fretted-harmonic;
  q('delta').textContent=delta===null?'—':precision(delta);
  const mismatch=!base||base.tuning!==q('tuning').value;
  q('transfer').disabled=mismatch||delta===null||Math.abs(delta)>100;
  q('transfer').textContent=confirm!==null?'Replace reading?':'Send string '+(6-locked)+' to Setup Lab';
  const message=waitingForMute?'Mute the harmonic briefly before playing the fretted note.':mismatch?'Match the tuning in setup B to send a reading.':confirm!==null?'String '+(6-locked)+' already has a reading. Press again to replace it.':
   delta!==null?(Math.abs(delta)>100?'Check both notes and repeat.':(Math.abs(delta)<.05?'Both readings match.':'Fretted note is '+(delta>0?'sharp.':'flat.'))+' Sending updates your draft only.'):
   harmonic===null?'Hold a steady 12th-fret harmonic, then press 1.':'Now play the fretted note at the 12th fret and press 2.';
  if(q('message').textContent!==message)q('message').textContent=message;
 }
 function blank(){
  frames=[];stable=null;lastFrame=-Infinity;lastTarget=null;
  q('note').textContent=mode==='pair'?pretty(octave(notes()[locked])):mode==='chromatic'?'—':pretty(notes()[last]);
  q('hz').textContent='— Hz';q('error').textContent='— ¢';q('advice').textContent=listening()?'Listening…':'Ready';
  q('needle').style.transform='rotate(0deg)';
  host.removeAttribute('data-signal');result();
 }
 function mark(){
  keys.forEach((b,i)=>{
   const isLock=mode==='pair'||mode==='lock';
   b.querySelector('b').textContent=pretty(notes()[i]);
   b.setAttribute('aria-label','String '+(6-i)+', '+pretty(notes()[i]));
   pressed(b,isLock&&locked===i);
   b.classList.toggle('tn-follow',mode==='auto'&&i===last);
  });
  for(const [id,value] of [['auto','auto'],['chromatic','chromatic'],['intonate','pair']])pressed(q(id),mode===value);
  q('target').textContent=mode==='chromatic'?'Nearest note':
    (mode==='pair'?'12th fret':mode==='lock'?'Locked':'Auto')+' · String '+(6-last)+' · '+(open(last)*(mode==='pair'?2:1)).toFixed(1)+' Hz';
  q('help').textContent=mode==='pair'?'Select a string. Compare the harmonic with the fretted note at the 12th fret.':
   mode==='lock'?'String '+(6-locked)+' locked. Choose another string or press Auto to follow your playing.':
   mode==='chromatic'?'Play one note at a time. The reference button plays the last selected open string.':
   'Pluck one open string. Tap its note to lock the target.';
  touchAudio();
 }
 function boardLink(){
  const href='/workshop/fretboard/?t='+tuning().id+'&a4='+q('a4').value+'&guitar='+getFamily()+(getGuitar?rigQuery({...getGuitar(),tuning:tuning().id}):'');
  q('board').href=href;q('practise').href=href+'#practice';
 }
 function update(next=mode,index=last){
  if(active==='tone')stop();
  boardLink();
  mode=next;locked=last=index;
  harmonic=fretted=confirm=null;waitingForMute=false;quietFrames=0;
  ignoreUntil=performance.now()+130;
  mark();blank();
 }
 function damped(samples){
  // Match a short quiet interval even in a room with a small constant noise floor.
  const n=Math.min(2048,samples.length);
  let sum=0,squares=0;
  for(let i=samples.length-n;i<samples.length;i++){
   const x=samples[i];sum+=x;squares+=x*x;
  }
  const rms=Math.sqrt(Math.max(0,squares/n-(sum/n)**2));
  quietFrames=rms<=quietBelow?quietFrames+1:0;
  if(quietFrames<2)return false;
  waitingForMute=false;ignoreUntil=performance.now()+100;blank();
  return true;
 }
 function reading(hit){
  if(!hit||performance.now()<ignoreUntil){if(host.hasAttribute('data-signal'))blank();return}
  lastRms=hit.rms;
  const hz=hit.hz;
  if(mode==='auto'){
   const offsets=notes().map((_,i)=>Math.abs(cents(hz,open(i))));
   const best=offsets.indexOf(Math.min(...offsets));
   if(best!==last&&offsets[last]-offsets[best]>3){last=best;mark();frames=[]}
  }
  const target=mode==='chromatic'?nearest(hz,+q('a4').value):
   {hz:open(last)*(mode==='pair'?2:1),note:mode==='pair'?octave(notes()[last]):notes()[last]};
  // Stability requires consecutive observations of the same target. A
  // stalled tab must not join readings on opposite sides of a long gap.
  if(expired()||target.hz!==lastTarget)frames=[];
  lastFrame=performance.now();lastTarget=target.hz;
  if(q('status').textContent==='Reading expired. Play the note again.')status('Listening on this device · stops after 2 min.');
  const diff=cents(hz,target.hz);
  if(Math.abs(diff)>60||hit.confidence<.85)frames=[];
  else{
   frames.push(diff);
   if(frames.length>4)frames.shift();
  }
  stable=frames.length===4&&Math.max(...frames)-Math.min(...frames)<5?frames.reduce((a,b)=>a+b,0)/4:null;
  const fine=Math.abs(diff)<=3;
  host.dataset.signal=fine?'true':'offset';
  q('note').textContent=pretty(target.note);
  q('hz').textContent=hz.toFixed(1)+' Hz';q('error').textContent=precision(diff);
  q('advice').textContent=Math.abs(diff)>80?'Check string & octave':fine?'In tune':diff>0?'Sharp':'Flat';
  q('needle').style.transform='rotate('+Math.max(-82,Math.min(82,Math.atan2(diff*3.06,83-59*Math.min(1,(diff/50)**2))*180/Math.PI))+'deg)';
  result();
 }
 const close=ctx=>{if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})};
 const release=s=>s?.getTracks().forEach(t=>t.stop());
 function stop(message='Audio off.'){
  ticket++;active='';
  if(waitingForMute||fretted===null)harmonic=fretted=confirm=null;
  waitingForMute=false;quietFrames=0;
  clearTimeout(timeout);clearInterval(interval);
  release(stream);stream=null;
  if(tone){tone.onended=null;try{tone.stop()}catch{}tone=null}
  close(context);context=null;
  blank();touchAudio();status(message);
 }
 function leave(){if(active)stop('Audio stopped. Tap to start again.')}
 function interrupted(ctx,id,kind){
  ctx.addEventListener?.('statechange',()=>{
   if(id===ticket&&ctx.state!=='running'&&(kind==='mic'||ctx.state==='closed'||ctx.state==='interrupted')){
    stop(kind==='mic'?'Microphone interrupted. Tap Start microphone to retry.':'Reference interrupted. Tap play to retry.');
   }
  });
 }
 const AudioEngine=window.AudioContext||window.webkitAudioContext;
 q('start').onclick=async()=>{
  if(listening()||active==='pending'){stop();return}
  leave();
  if(!AudioEngine||!navigator.mediaDevices?.getUserMedia){status('Microphone unavailable. Try a secure browser or play a reference note.');return}
  const id=++ticket;
  active='pending';touchAudio();status('Waiting for microphone permission…');
  try{
   const ctx=context=new AudioEngine();
   const resumed=ctx.resume().catch(()=>false);
   const input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false},video:false});
   if(id!==ticket){release(input);return}
   stream=input;
   status('Connecting your microphone…');
   timeout=setTimeout(()=>{if(id===ticket)stop('Microphone did not start. Check your input and try again.')},8000);
   const track=stream.getAudioTracks()[0];
   track?.addEventListener('ended',()=>{if(id===ticket)stop('Microphone disconnected.')},{once:true});
   if(!track||track.readyState==='ended'||document.hidden){stop('Microphone unavailable.');return}
   if(await resumed===false||ctx.state!=='running')throw Error();
   if(id!==ticket)return;
   if(document.hidden||track.readyState==='ended'){stop('Microphone unavailable.');return}
   track.addEventListener('mute',()=>{
    if(id===ticket)stop('Microphone muted. Check your input, then tap Start microphone.');
   },{once:true});
   interrupted(ctx,id,'mic');
   const source=ctx.createMediaStreamSource(input),analyser=ctx.createAnalyser();
   analyser.fftSize=ctx.sampleRate>96000?16384:8192;
   source.connect(analyser);
   const samples=new Float32Array(analyser.fftSize);
   clearTimeout(timeout);active='mic';touchAudio();blank();status('Listening on this device · stops after 2 min.');
   interval=setInterval(()=>{
    if(id!==ticket)return;
    if(ctx.state!=='running'){stop('Microphone interrupted.');return}
    try{
     if(document.hidden||track.readyState==='ended'||track.muted){stop('Microphone unavailable. Tap Start microphone to retry.');return}
     analyser.getFloatTimeDomainData(samples);
     if(waitingForMute){damped(samples);return}
     reading(detect(samples,ctx.sampleRate));
    }
    catch{stop('Could not read audio. Please restart the tuner.')}
   },75);
   timeout=setTimeout(()=>{if(id===ticket)stop('Two-minute limit reached. Start again when ready.')},120000);
  }catch(e){
   if(id===ticket)stop(e.name==='NotAllowedError'?'Microphone permission denied. You can still play a reference note.':'Microphone unavailable. Try a reference note or check your input.');
  }
 };
 q('play').onclick=async()=>{
  if(tone){stop();return}
  leave();
  if(!AudioEngine){status('Audio playback unavailable.');return}
  const id=++ticket;
  try{
   const ctx=context=new AudioEngine();
   active='tone';
   const node=tone=ctx.createOscillator(),gain=ctx.createGain();
   node.frequency.value=open(last)*(mode==='pair'?2:1);
   node.connect(gain);gain.connect(ctx.destination);
   const now=ctx.currentTime;
   gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.085,now+.035);
   gain.gain.setValueAtTime(.085,now+2.87);gain.gain.linearRampToValueAtTime(0,now+3);
   node.onended=()=>{if(id===ticket)stop()};
   node.start(now);node.stop(now+3);touchAudio();status('Playing a three-second reference.');
   timeout=setTimeout(()=>{if(id===ticket)stop()},3800);
   await ctx.resume();
   if(id===ticket)interrupted(ctx,id,'tone');
  }catch{if(id===ticket)stop('Reference playback unavailable.')}
 };
 for(const id of ['tuning','a4'])q(id).onchange=()=>update();
 q('auto').onclick=()=>update('auto');
 q('chromatic').onclick=()=>update('chromatic');
 q('intonate').onclick=()=>update(mode==='pair'?'lock':'pair');
 keys.forEach((b,i)=>{b.onclick=()=>update(mode==='pair'?'pair':'lock',i)});
 function capture(first){
  if(waitingForMute||stable===null||!listening()||mode!=='pair')return;
  if(expired()){blank();status('Reading expired. Play the note again.');return}
  if(first){
   harmonic=stable;fretted=null;waitingForMute=true;quietFrames=0;
   quietBelow=Math.max(.002,Math.min(.04,lastRms*.16));
  }
  else if(harmonic!==null)fretted=stable;
  confirm=null;ignoreUntil=performance.now()+190;blank();
 }
 q('harmonic').onclick=()=>capture(true);
 q('fretted').onclick=()=>capture(false);
 let studioKey=getGuitar?.().tuning;
 if(studioKey&&!(location.hash==='#guitar-tuner'&&tunings.some(t=>t.id===new URLSearchParams(location.search).get('tune'))))q('tuning').value=studioKey;
 function sync(){
  const next=getGuitar?.().tuning;
  if(next&&next!==studioKey){
   studioKey=next;stop();q('tuning').value=next;update('auto');
  }
  boardLink();
  const current=state();
  base=current;
  if(targetKey!==current?.key){
   targetKey=current?.key;
   if(mode==='pair')update();
  }
  q('from-b').disabled=!base;
  q('from-b').textContent=base?'Use setup B · '+tunings.find(t=>t.id===base.tuning).label:'Check setup B';
  result();
 }
 function useB(pair){
  sync();if(!base)return;
  q('tuning').value=base.tuning;
  update(pair?'pair':'auto');
 }
 q('from-b').onclick=()=>useB(mode==='pair');
 q('transfer').onclick=()=>{
  const app=getLab(),now=state();
  if(!app||!now||targetKey!==now.key||mode!=='pair'||q('transfer').disabled){sync();return}
  const n=6-locked,old=now.readings['intonation'+n];
  if(old&&confirm!==old){confirm=old;result();return}
  const value=(fretted-harmonic).toFixed(1);
  stop();
  document.getElementById('setup-lab').dispatchEvent(new Event('studio:reveal',{bubbles:true}));
  app.insert(n,value);update('lock');
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
 window.addEventListener('pagehide',leave);
 document.addEventListener('freeze',leave);
 window.addEventListener('hashchange',()=>{if(location.hash!=='#guitar-tuner')leave()});
 if(window.IntersectionObserver)new IntersectionObserver(entries=>{
  if(!entries[entries.length-1].isIntersecting)leave();
 }).observe(host);
 else window.addEventListener('scroll',()=>{
  if(!active)return;
  const rect=host.getBoundingClientRect();
  if(rect.bottom<=0||rect.top>=innerHeight)leave();
 },{passive:true});
 if(location.hash==='#guitar-tuner'||(location.hash.startsWith('#rs1.')&&new URLSearchParams(location.search).get('tool')==='guitar-tuner')){
  const params=new URLSearchParams(location.search);
  const t=params.get('tune'),ref=params.get('a4');
  if(tunings.some(v=>v.id===t)){
   q('tuning').value=t;
   if(Array.from(q('a4').options).some(o=>o.value===ref))q('a4').value=ref;
  }
 }
 status('Private · audio stays on your device.');
 update();
 return {sync,useB,leave};
}
