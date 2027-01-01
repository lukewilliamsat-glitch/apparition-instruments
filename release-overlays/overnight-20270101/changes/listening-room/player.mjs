import {takes,historyLog,extras,peakLabel} from './session-log.mjs';
import {identification,referenceCurves,results as displayScore,markup as identifyMarkup} from './abx.mjs?v=249';
import {rounds,tally,alternator,sameComparison} from './rounds.mjs';
import {createDeck} from './engine.mjs?v=79a';
import {phrases,renderPhrase,importClip} from './sources.mjs?v=262';
import {trial,readCurves,chartLine,waveform} from './compare.mjs?v=79a';

const icon=path=>'<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
const play=icon('M6 4l13 8-13 8Z'),square=icon('M6 6h12v12H6Z');
import {labels as tunes} from '../workshop/tunings.mjs?cx=88';
const markup=`
<div class="lr-console">
 <div class="lr-monitor">
  <div class="lr-inputs">
   <label class="lr-select"><span class="lr-sr">Phrase</span><select data-source></select></label>
   <label class="lr-select lr-tune"><span class="lr-sr">Loop tuning</span><select data-tuning></select></label>
   <button data-import type="button" aria-label="Import local audio" title="Import local audio">${icon('M3 18V5a1 1 0 0 1 1-1h5l2 3h8a1 1 0 0 1 1 1v2M3 19h16l3-9H6Z')}<span>Import</span></button>
   <input type="file" hidden data-audio accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac,.webm">
  </div>
  <div class="lr-file" hidden><span data-file-status role="status"></span><button type="button" data-remove hidden>Remove</button></div>
  <div class="lr-screen">
   <div class="lr-display-head"><span data-topic></span><span data-indicator>Response · dB</span></div>
   <div class="lr-chart">
    <div class="lr-grid" aria-hidden="true">${[0,1,2,3,4].map((n)=>'<i style="top:'+n*25+'%"><b>'+['+15','0','−15','−30','−45'][n]+'</b></i>').join('')}</div>
    <canvas width="768" height="220" hidden data-spectrum aria-hidden="true"></canvas>
    <svg class="lr-curves" role="img" aria-label="Modelled circuit gain in decibels, 20 Hz to 20 kHz" viewBox="0 0 600 120" preserveAspectRatio="none">
     <path data-line="0"></path><path data-line="1"></path>
    </svg>
    <div class="lr-axis" aria-hidden="true"><span>20</span><span>200</span><span>2k</span><span>20k Hz</span></div>
   </div>
   <div class="lr-secret" hidden>
    ${icon('M2 12q10-15 20 0-10 15-20 0m7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 3l18 18')}
    <strong>Trust your ears.</strong><span>Switch between X and Y, then pick your favourite.</span>
   </div>
   <div class="lr-time">
    <button type="button" data-transport disabled aria-pressed="false" aria-label="Play loop">${play}</button>
    <div class="lr-wave" aria-hidden="true">
     <svg viewBox="0 0 672 40" preserveAspectRatio="none"><path></path></svg>
     <svg viewBox="0 0 672 40" preserveAspectRatio="none"><path></path></svg>
     <i></i>
    </div>
    <span data-length>—</span>
   </div>
  </div>
  <div class="lr-pair" role="group" aria-label="Choose a circuit">
   ${[0,1].map(i=>'<button data-side="'+i+'" type="button"><b></b><span></span></button>').join('')}
   <button data-side="2" type="button" hidden><b>X</b><span>Unknown</span></button>
  </div>
  <label class="lr-switch">Auto switch<select data-every aria-label="Auto switch"><option value="0">Manual</option><option value="2">Every 2 seconds</option><option value="4">Every 4 seconds</option><option value="8">Every 8 seconds</option></select></label>
  <div class="lr-feedback"><span role="status" data-status></span><span data-diff></span></div>
 </div>
 <div class="lr-channel">
  <div class="lr-channel-head"><span data-channel></span><button type="button" data-blind>${icon('M2 12q10-15 20 0-10 15-20 0M4 3l16 18')}<span>Blind test</span></button></div>
  <p data-verdict role="status" hidden></p>
  <div class="lr-tally" hidden>
   <strong data-count></strong>
   <span>For this session. Changing the sound resets the tally.</span>
   <div><button type="button" data-again>Another round</button><button type="button" data-clear-score>Reset tally</button></div>
  </div>
  <div class="lr-edit">
   <div class="lr-faders"></div>
   <div class="lr-options"></div>
   <p data-explain></p>
  </div>
  ${identifyMarkup}
  <div class="lr-vote" hidden>
   <strong>Which do you prefer?</strong>
   <div><button type="button" data-vote="0">X</button><button type="button" data-vote="1">Y</button><button type="button" data-vote="2">No difference</button></div>
   <p data-prompt></p>
  </div>
 </div>
</div>
<details class="lr-about"><summary>Using your own recording</summary>
 <p>Import a clean, unprocessed guitar take. Audio stays in this page’s memory. Nothing is uploaded or added to shared links. Remove the take to release it.</p>
 <p>Use a short WAV or a format your browser can decode. Maximum 12 MB. Keep compressed audio to 60 seconds or less. The first 12 seconds loop in mono. Recorded pickups and amps already colour the signal. This adds a modelled filter and cannot undo that colour.</p>
</details>`;
const text=(el,s)=>{if(el.textContent!==s)el.textContent=s};
const seconds=n=>n.toFixed(1)+' s';
const letters=['A','B'];

export function mountDeck(root,session){
 const controller=new AbortController(),deck=createDeck(),test=trial();
 const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:controller.signal});
 if(!document.querySelector('link[href^="/workshop/notebook.css"]')){
  const style=document.createElement('link');style.rel='stylesheet';style.href='/workshop/notebook.css?v=205';document.head.append(style);
 }
 if(!document.querySelector('link[href="/listening-room/takes.css"]')){
  const css=document.createElement('link');css.rel='stylesheet';css.href='/listening-room/takes.css';document.head.append(css);
 }
 root.classList.add('lr79');root.innerHTML=markup+extras;
 const record=historyLog(root,listen),touch=root.querySelector('[data-touch]');
 const logResult=detail=>record([detail,source.selectedOptions[0]?.textContent, ...(touch.disabled?[]:[touch.selectedOptions[0]?.textContent,activeTuning]),...current.labels].join(' · '));
 let peakTime=0;
 const q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s));
 const source=q('[data-source]'),tuning=q('[data-tuning]'),transport=q('[data-transport]'),file=q('[data-audio]');
 const lines=all('[data-line]'),sides=all('[data-side]'),vote=all('[data-vote]'),canvas=q('canvas');
 const timer=alternator(),score=rounds(),quiz=identification();
 if(!document.querySelector('link[href*="/listening-room/abx.css"]')){
  const style=document.createElement('link');style.rel='stylesheet';style.href=new URL('./abx.css?v=249',import.meta.url);document.head.append(style);
 }
 const plan=q('[data-abx-plan]'),form=q('.ax-quiz'),startQuiz=q('[data-abx-start]'),answer=all('[data-answer]');
 const align=q('[data-abx-align]'),report=q('.ax-score');
 let comparison=null,aligned=false;
 const blind=()=>test.hidden||quiz.active;
 const audible=()=>quiz.active?quiz.channel:test.channel;
 function clearReport(){report.replaceChildren();report.hidden=true}
 function validComparison(){
  if(quiz.active)return;
  comparison=null;
  if(clip&&current){
   try{
    aligned=align.value==='align';
    comparison=referenceCurves(current.curves,aligned);
    text(q('[data-abx-note]'),aligned?'The louder response at 1 kHz is turned down to the other one. Perceived loudness may still differ.':'As modelled keeps any level differences between the circuits.');
   }catch(e){text(q('[data-abx-note]'),e.message)}
  }else text(q('[data-abx-note]'),'Choose a playable loop and two different circuits.');
  startQuiz.disabled=!comparison;
 }
 function showRound(){
  if(!quiz.active)return;
  text(q('[data-abx-progress]'),'Round '+quiz.step+' of '+quiz.total);
  q('.ax-track i').style.width=((quiz.step-1)/quiz.total*100)+'%';
  text(q('[data-abx-prompt]'),quiz.ready?'Which reference matches X?':
   'Listen to '+quiz.missing.map(i=>'ABX'[i]).join(', ')+' before answering.');
  for(const btn of answer)btn.disabled=!quiz.ready;
 }
 function showScore(){
  const result=score.read();
  q('.lr-tally').hidden=blind()||!result.count;
  text(q('[data-count]'),blind()||!result.count?'':tally(result));
  session.score?.(result);
 }
 function clearScore(){
  if(!score.read().count)return;
  score.reset();showScore();setVerdict('');
 }
 listen(q('[data-every]'),'change',e=>{
  timer.set(+e.target.value,performance.now());
  if(!playing)timer.stop();
 });
 listen(q('[data-clear-score]'),'click',()=>{clearScore();q('[data-blind]').focus()});
 listen(q('[data-again]'),'click',()=>{q('[data-blind]').click();transport.focus()});
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const status=s=>text(q('[data-status]'),s);
 const playerState=()=>!document.hidden&&!controller.signal.aborted;
 let current,clip,imported,task,run=0,raf,hearing,preparing=false,starting=false,playing=false,last=0,renderId;
 let activeTuning=session.tuning,chosen=phrases[0].id;
 const dials=[],options=[];
 function setVerdict(s){
  const box=q('[data-verdict]');text(box,s);box.hidden=!s;
 }
 function resultPrompt(){
  for(const v of vote)v.disabled=!test.ready;
  text(q('[data-prompt]'),test.ready?'Your choice will reveal both circuits.':'Play both sides to unlock the reveal.');
 }
 function markHeard(){
  clearTimeout(hearing);
  if(playing&&blind())hearing=setTimeout(()=>{
   if(playing&&deck.active()&&blind()&&playerState()){
    if(quiz.active){quiz.listened();showRound()}
    else{test.listened();resultPrompt()}
   }
  },350);
 }
 function side(){
  const selected=quiz.active?quiz.side:test.side;
  for(const [i,b] of sides.entries()){
   b.hidden=i===2&&!quiz.active;
   if(b.hidden){b.setAttribute('aria-pressed','false');continue}
   const id=quiz.active?'ABX'[i]:test.hidden?['X','Y'][i]:letters[i];
   text(b.querySelector('b'),id);
   text(b.querySelector('span'),quiz.active?(i===2?'Unknown':'Reference'):test.hidden?'Sample '+id:current.labels[i].replace(/ (nF|pF|kΩ|MΩ)\b/g,'\u00a0$1'));
   b.setAttribute('aria-pressed',String(i===selected));
   lines[i]?.classList.toggle('lr-hot',!blind()&&i===selected);
  }
  root.dataset.choice=String(selected);
  if(playing||starting)deck.select(audible());
  markHeard();
 }
 function message(){
  if(!current)return;
  const id=quiz.active?'ABX'[quiz.side]:(test.hidden?['X','Y']:letters)[test.side];
  status(current.muted[audible()]?'Muted · Raise the volume':playing?'Playing '+id+' · Looping':starting?'Starting…':'Ready · Start with sound low');
 }
 function paintBlind(){
  const hidden=blind();
  q('.lr-takes').hidden=hidden;
  q('[data-peak]').textContent='';
  root.classList.toggle('lr-blind',hidden);
  root.classList.toggle('lr-abx',quiz.active);
  session.blind?.(hidden);
  for(const s of ['.lr-edit','.lr-chart','[data-diff]'])q(s).hidden=hidden;
  q('.lr-vote').hidden=!test.hidden;
  q('.lr-secret').hidden=!hidden;
  text(q('.lr-secret strong'),quiz.active?'Which is X?':'Trust your ears.');
  text(q('.lr-secret span'),quiz.active?'A and B stay fixed. X is chosen again each round.':'Switch between X and Y, then pick your favourite.');
  for(const e of [source,tuning,q('[data-import]'),q('[data-remove]')])e.disabled=hidden;
  q('[data-blind] span').textContent=test.hidden?'End test':'Blind test';
  q('[data-blind]').hidden=q('.lr-switch').hidden=quiz.active;
  q('.lr-identify').hidden=test.hidden;
  plan.hidden=quiz.active;form.hidden=!quiz.active;
  text(q('[data-channel]'),quiz.active?'ABX · '+(aligned?'Matched at 1 kHz':'Modelled levels'):test.hidden?'Blind test':session.title);
  const tempo=phrases.find(p=>p.id===source.value)?.description.split(' · ').pop();
  text(q('[data-topic]'),quiz.active?'Identify the unknown':test.hidden?'Random order':current.topic||(tempo||'My recording'));
  q('[data-indicator]').hidden=hidden;
  showScore();resultPrompt();validComparison();showRound();side();message();
 }
 function resetTest(){
  if(quiz.active){stop();quiz.cancel();paintBlind()}
  if(test.hidden){test.cancel();paintBlind()}
  clearReport();setVerdict('');
 }
 function draw(){
  const model=session.read();
  const next={...model,...readCurves(model.curves)};
  if(!sameComparison(current,next)){clearScore();clearReport()}
  current=next;
  for(const [i,path] of lines.entries())path.setAttribute('d',chartLine(current.curves[i]));
  const k=200,diff=current.curves[1][k]-current.curves[0][k];
  text(q('[data-diff]'),current.muted.some(Boolean)?'':current.same?'Curves match':'B − A at 2 kHz  '+(diff>.049?'+':'')+(Math.abs(diff)<.05?'0.0':diff.toFixed(1))+' dB');
  const match=current.same&&current.topic==='Tone Explorer'&&!current.muted[0]?'The two responses match. Pick a different voice or pin a curve in Tone Explorer. ':'';
  text(q('[data-explain]'),match+(current.hint||session.hint));
  if(starting||playing)deck.setCurves(current.curves);
  q('[data-blind]').disabled=current.muted.some(Boolean)||!clip;
  paintBlind();
 }
 function refresh(){
  cancelAnimationFrame(renderId);
  try{
   draw();
   transport.disabled=!clip;
  }catch{
   stop('Response unavailable. Change a control to retry.');
   current=null;transport.disabled=true;q('[data-blind]').disabled=true;validComparison();
   for(const path of lines)path.removeAttribute('d');
  }
 }
 function action(key,value){
  resetTest();
  session.set(key,value);
  cancelAnimationFrame(renderId);renderId=requestAnimationFrame(refresh);
 }
 for(const d of session.dials){
  const row=document.createElement('label');
  row.className='lr-knob';
  row.innerHTML='<i aria-hidden="true"><i></i></i><span></span><output></output><input type="range" min="0" max="10" data-live>';
  const input=row.querySelector('input');
  input.step=String(d.step||1);text(row.querySelector('span'),d.label);
  input.setAttribute('aria-label',d.label);
  const sync=value=>{
   input.value=value;text(row.querySelector('output'),String(value));
   row.style.setProperty('--angle',(+value*27-135)+'deg');
   row.style.setProperty('--pos',(+value*10)+'%');
  };
  listen(input,'input',()=>{sync(+input.value);action(d.key,+input.value)});
  const knob=row.querySelector('i');
  let drag;
  listen(knob,'pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return;
   e.preventDefault();knob.setPointerCapture(e.pointerId);
   input.focus({preventScroll:true});
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,value:+input.value};
  });
  listen(knob,'pointermove',e=>{
   if(!drag||drag.id!==e.pointerId||!knob.hasPointerCapture(e.pointerId))return;
   const old=input.value;
   input.value=String(drag.value+(drag.y-e.clientY+e.clientX-drag.x)/14);
   if(input.value!==old)input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  listen(knob,'lostpointercapture',()=>{drag=null});
  q('.lr-faders').append(row);dials.push(sync);
 }
 for(const o of session.options||[]){
  const label=document.createElement('label');label.textContent=o.label;
  const el=document.createElement('select');
  el.setAttribute('aria-label',o.label);
  for(const [v,s] of Object.entries(o.values))el.add(new Option(s,v));
  label.append(el);q('.lr-options').append(label);
  listen(el,'change',()=>action(o.key,el.value));
  options.push(v=>{el.value=String(v)});
 }
 for(const phrase of phrases)source.add(new Option(phrase.label,phrase.id));
 for(const [id,label] of Object.entries(takes))source.add(new Option(label,id));
 listen(touch,'change',()=>prepare());
 for(const [k,v] of Object.entries(tunes))tuning.add(new Option(v,k));
 tuning.value=activeTuning;
 function sync(){
  session.dials.forEach((d,i)=>dials[i](d.value));
  session.options?.forEach((d,i)=>options[i](d.value));
  if(session.tuning!==activeTuning){
   activeTuning=session.tuning;tuning.value=activeTuning;
   if(source.value!=='local')prepare();
  }
  resetTest();
  if(session.side!=null)test.select(session.side);
  refresh();
 }
 function spectra(){
  const output=deck.spectrum();if(!output||!output.bins.length)return;
  const {bins,sampleRate}=output,w=canvas.width,h=canvas.height;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
  ctx.fillStyle=test.side?'#eeb765':'#7ce6d6';
  const band=sampleRate/(2*bins.length);
  for(let i=0;i<96;i++){
   const start=Math.max(1,Math.floor(20*1000**(i/96)/band)),end=Math.min(bins.length,Math.ceil(20*1000**((i+1)/96)/band));
   let peak=-96;
   for(let j=start;j<end;j++)peak=Math.max(peak,bins[j]);
   const height=Math.min(1,Math.max(0,(peak+90)/90))*h;
   ctx.fillRect(Math.floor(i*w/96),h-height,w/96-2,height);
  }
 }
 function animate(time){
  if(!playing)return;
  if(!deck.active()){stop('Playback interrupted. Tap play to resume.');return}
  if(!playerState()){stop('Stopped.');return}
  if(!quiz.active&&timer.due(time))selectSide(1-test.side);
  if(time-last>(motion.matches?400:40)){
   last=time;
   if(!motion.matches)q('.lr-wave').style.setProperty('--head',(deck.progress()*100)+'%');
   canvas.hidden=motion.matches||blind();
   if(!canvas.hidden)spectra();
   if(!blind()&&time-peakTime>450){
    const frame=deck.spectrum();if(frame)text(q('[data-peak]'),peakLabel(frame));peakTime=time;
   }
   text(q('[data-indicator]'),motion.matches?'Response · dB':'Output spectrum');
  }
  raf=requestAnimationFrame(animate);
 }
 function stop(note){
  timer.stop();++run;clearTimeout(hearing);cancelAnimationFrame(raf);
  starting=playing=false;deck.stop();
  text(q('[data-peak]'),'');canvas.hidden=true;transport.innerHTML=play;
  transport.setAttribute('aria-label','Play loop');transport.setAttribute('aria-pressed','false');
  q('.lr-wave').style.setProperty('--head','0%');
  text(q('[data-indicator]'),'Response · dB');
  if(note)status(note);else message();
 }
 async function playLoop(){
  if(playing||starting){stop('Stopped.');return}
  if(!clip||!current||!playerState())return;
  const id=++run;
  starting=true;message();
  transport.innerHTML=square;transport.setAttribute('aria-label','Stop loop');
  try{
   const ok=await deck.start(clip,quiz.active?comparison.curves:current.curves,audible());
   if(id!==run)return;
   if(!ok||!playerState())throw Error();
   starting=false;playing=true;if(!quiz.active)timer.restart(performance.now());
   transport.setAttribute('aria-pressed','true');
   message();markHeard();raf=requestAnimationFrame(animate);
  }catch{if(id===run)stop('Couldn’t start audio. Tap play to retry.')}
 }
 function fileMessage(note){
  text(q('[data-file-status]'),note);q('[data-remove]').hidden=!imported;
  q('.lr-file').hidden=!imported&&!note;
 }
 function showClip(value){
  clip=value;preparing=false;
  transport.disabled=!clip||!current;
  const line=clip?waveform(clip):'';
  for(const path of all('.lr-wave path'))path.setAttribute('d',line);
  text(q('[data-length]'),clip?seconds(clip.samples.length/clip.sampleRate):'—');
  q('[data-blind]').disabled=!clip||!current||current.muted.some(Boolean);
  touch.disabled=q('.lr-tune').hidden=source.value==='local'||Object.hasOwn(takes,source.value);
  if(clip&&current)paintBlind();else validComparison()
 }
 async function prepare(recording){
  if(preparing&&!recording)fileMessage(imported?'On this device only':'');
  task?.abort();const abort=task=new AbortController();
  stop();resetTest();clearScore();showClip(null);
  preparing=true;status(recording?'Reading locally…':'Preparing loop…');
  const id=source.value;
  if(id!=='local')chosen=id;
  try{
   let next;
   if(recording){
    fileMessage('Reading on this device…');
    next=await importClip(recording,abort.signal);
    if(abort.signal.aborted)return;
    imported=next;
    if(!source.querySelector('[value="local"]'))source.add(new Option('My recording','local'));
    source.value='local';
    fileMessage(next.truncated?'First 12 seconds · On device':'On this device only');
   }else if(id==='local')next=imported;
   else if(Object.hasOwn(takes,id)){
    const response=await fetch('/listening-room/'+id+'.wav',{signal:abort.signal});
    if(!response.ok)throw Error('Take unavailable');
    next=await importClip(await response.blob(),abort.signal);
   }else next=await renderPhrase(id,activeTuning,abort.signal,touch.value);
   if(!abort.signal.aborted)showClip(next);
  }catch(error){
   if(abort.signal.aborted)return;
   if(recording){
    preparing=false;fileMessage(error?.message||'Couldn’t read the recording. Try a short WAV.');
    await prepare();return;
   }
   showClip(null);status('Loop unavailable. Choose another source.');
  }
 }
 listen(source,'change',()=>prepare());
 listen(tuning,'change',()=>{activeTuning=tuning.value;session.tuning=activeTuning;session.retune?.(activeTuning);prepare()});
 listen(q('[data-import]'),'click',()=>{stop();file.click()});
 listen(file,'change',()=>{
  const recording=file.files?.[0];file.value='';
  if(recording)prepare(recording);
 });
 function remove(){
  imported=null;file.value='';fileMessage('');
  if(source.value==='local'||preparing){source.value=chosen;prepare()}
  source.querySelector('[value="local"]')?.remove();
 }
 listen(q('[data-remove]'),'click',remove);
 listen(transport,'click',playLoop);
 function selectSide(i){
  if(quiz.active)quiz.select(i);
  else if(i<2)test.select(i);else return;
  side();message();if(!blind())session.select?.(i);
 }
 for(const [i,button] of sides.entries())listen(button,'click',()=>{
  if(playing&&!quiz.active)timer.restart(performance.now());
  selectSide(i);
 });
 listen(align,'change',validComparison);
 listen(startQuiz,'click',()=>{
  if(quiz.active||test.hidden||!clip||!current)return;
  validComparison();if(!comparison)return;
  stop();clearReport();setVerdict('');
  quiz.begin(Number(q('[data-abx-size]').value));
  paintBlind();transport.focus();
 });
 listen(q('[data-abx-cancel]'),'click',()=>{
  if(!quiz.active)return;
  stop();quiz.cancel();paintBlind();startQuiz.focus();
 });
 listen(root,'keydown',e=>{
  if(!quiz.active||e.repeat||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,select,textarea,[contenteditable]'))return;
  const k=['a','b','x'].indexOf(e.key.toLowerCase());
  if(k<0)return;
  e.preventDefault();selectSide(k);
 });
 for(const [i,button] of answer.entries())listen(button,'click',()=>{
  if(!quiz.ready)return;
  const result=quiz.answer(i);
  if(!result){
   side();message();showRound();sides[0].focus({preventScroll:true});return;
  }
  stop();paintBlind();
  displayScore(report,result,aligned,current.labels);
  logResult('ABX '+result.correct+'/'+result.count+(aligned?' · 1 kHz match':' · modelled levels'));
  plan.open=false;report.focus({preventScroll:true});report.scrollIntoView({block:'nearest'});
 });
 listen(q('[data-blind]'),'click',()=>{
  if(quiz.active)return;
  stop();clearReport();setVerdict('');
  if(test.hidden)test.cancel();else test.begin();
  paintBlind();
 });
 for(const [i,button] of vote.entries())listen(button,'click',()=>{
  if(!test.ready)return;
  const result=test.reveal(i);score.add(result.choice);if(playing)timer.restart(performance.now());
  const answer=result.choice==null?'No preference.':'You chose '+letters[test.channel]+'.';
  const describe=n=>letters[n]+' · '+current.labels[n];
  paintBlind();session.select?.(test.channel);
  logResult(answer);setVerdict(answer+' X was '+describe(result.order[0])+'. Y was '+describe(result.order[1])+'.');
  q('[data-blind]').focus({preventScroll:true});
  q('[data-verdict]').scrollIntoView({block:'nearest'});
 });
 listen(document,'visibilitychange',()=>{if(document.hidden)stop('Stopped.')});
 listen(document,'keydown',ev=>{if(ev.key==='Escape'&&(playing||starting))stop('Stopped.')});
 listen(window,'pagehide',e=>{stop();if(e.persisted){remove();resetTest()}else destroy()});
 function destroy(){
  controller.abort();task?.abort();stop();quiz.cancel();comparison=null;cancelAnimationFrame(renderId);
  clip=imported=null;file.value='';deck.dispose().catch(()=>{});root.replaceChildren();
 }
 sync();prepare();
 return {sync,stop,destroy,resetTest};
}
