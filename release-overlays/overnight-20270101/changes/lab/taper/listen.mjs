// One source feeds one gain node. Switching tracks never restarts a recording.
export const listenPanel=`<div class="rule listening">
 <div class="line"><h3>Hear the difference</h3><small id="sound-source">220 Hz test tone</small></div>
 <p>Turn your volume down first. Switch A and B while moving the knob. This changes level only, using the same source and output setting for both.</p>
 <div class="actions"><button type="button" data-sound="a" aria-pressed="false">Play A</button>
 <button type="button" data-sound="b" aria-pressed="false">Play B</button>
 <button type="button" data-sound="stop" disabled>Stop</button></div>
 <div class="line"><label>Preview level <output id="level">20%</output><input type="range" name="level" min="0" max="100" value="20"></label>
 <span id="transport" role="status">Stopped</span></div>
 <details><summary>Use a dry guitar recording</summary>
 <p>Choose a short mono or stereo WAV up to 12 MB. The first 12 seconds loop in memory. No upload or saved copy. Playback stops after 30 seconds.</p>
 <label>Local recording<input type="file" accept="audio/wav,.wav,.wave" id="audio-file"></label>
 <div class="actions rule"><button type="button" data-sound="clear" disabled>Clear clip and use test tone</button></div></details></div>`;

export function monitor(root){
 const el=s=>root.querySelector(s),control=k=>el('[data-sound="'+k+'"]');
 const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
 let ctx=null,player=null,gain=null,which='',reading=null,clip=null,loading=null,expiry=0,attempt=0;
 function paint(message){
  if(!el('#transport'))return;
  for(const k of ['a','b']){
   const button=control(k);
   button.disabled=!reading||!!loading||!Context;
   button.setAttribute('aria-pressed',String(k===which))
  }
  control('stop').disabled=!which;
  control('clear').disabled=!clip&&!loading;
  el('#sound-source').textContent=clip?'Local WAV · '+clip.duration.toFixed(1)+' s':'220 Hz test tone';
  el('#level').textContent=el('[name=level]').value+'%';
  el('#transport').textContent=!Context?'Audio unavailable':message||(loading?'Reading your clip…':!reading?'Check readings':which?'Playing '+which.toUpperCase()+' · 30 s limit':'Stopped')
 }
 function volume(){
  if(!reading||!which||!gain)return;
  const master=Number(el('[name=level]').value)/100;
  const value=reading[which].gain*master*(clip ? .48 : .11);
  gain.gain.setTargetAtTime(value,ctx.currentTime,.012)
 }
 function stop(message,immediate=false){
  attempt++;clearTimeout(expiry);
  const node=player,amp=gain;
  player=null;gain=null;which='';
  if(node&&amp){
   const end=ctx.currentTime+(immediate?0:.025);
   amp.gain.cancelScheduledValues(ctx.currentTime);
   if(immediate)amp.gain.value=0;
   else amp.gain.setTargetAtTime(0,ctx.currentTime,.004);
   try{node.stop(end)}catch{}
  }
  paint(message)
 }
 async function play(key){
  if(!reading||loading||!Context||!['a','b'].includes(key))return;
  if(player&&ctx.state==='running'){which=key;volume();paint();return}
  if(player)stop();
  const turn=++attempt;
  which=key;paint('Starting…');
  try{
   ctx??=new Context();
   await ctx.resume();
   if(turn!==attempt||!reading||document.hidden)return;
   const amp=ctx.createGain();amp.gain.value=0;
   const node=clip?ctx.createBufferSource():ctx.createOscillator();
   if(clip){
    node.buffer=ctx.createBuffer(1,clip.samples.length,clip.sampleRate);
    node.buffer.copyToChannel(clip.samples,0);node.loop=true
   }else node.frequency.value=220;
   gain=amp;player=node;
   node.connect(amp);amp.connect(ctx.destination);
   node.onended=()=>{node.disconnect();amp.disconnect();if(node===player)stop()};
   node.start();node.stop(ctx.currentTime+30);
   volume();paint();
   expiry=setTimeout(()=>stop(),29960)
  }catch{if(turn===attempt)stop('Playback unavailable. Try the test tone or another browser.')}
 }
 function clear(){
  loading?.abort();loading=null;clip=null;
  if(el('#audio-file'))el('#audio-file').value='';
  stop('',true)
 }
 root.addEventListener('change',async e=>{
  if(e.target.id!=='audio-file')return;
  const file=e.target.files?.[0];if(!file)return;
  clear();
  const current=new AbortController();loading=current;paint();
  try{
   const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
   const start=String.fromCharCode(...bytes);
   if(!start.startsWith('RIFF')||!start.endsWith('WAVE'))throw Error('Choose a WAV recording.');
   const {importClip}=await import('../../listening-room/sources.mjs');
   const value=await importClip(file,current.signal);
   if(loading!==current)return;
   clip=value;loading=null;paint('Ready. Choose A or B.')
  }catch(e){
   if(loading===current){loading=null;paint(e.message||'Cannot read WAV file.')}
  }
 });
 root.addEventListener('click',e=>{
  const key=e.target.closest('button[data-sound]')?.dataset.sound;
  if(key==='clear')clear();else if(key==='stop')stop();else if(key)play(key)
 });
 root.addEventListener('input',e=>{if(e.target.name==='level'){volume();paint()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('',true)});
 window.addEventListener('pagehide',()=>{clear();ctx?.close().catch(()=>{});ctx=null});
 window.addEventListener('beforeprint',()=>stop('',true));
 return {set(value){reading=value;if(!reading)stop('',true);else{volume();paint()}},stop:()=>stop('',true)}
}
