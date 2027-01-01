
import {logBands} from './analysis.mjs';
export function inputMeter({status,frame,take,progress}){
 let generation=0,serial=0,ctx,stream,src,analyser,node,watch,timer,session;
 function stop(message='Input off'){
  generation++;serial++;clearTimeout(timer);clearTimeout(watch);session=null;
  if(node){node.port.onmessage=null;node.port.close();node.onprocessorerror=null;node.disconnect();node=null}
  if(stream)for(const t of stream.getTracks()){t.onended=null;t.stop()}
  stream=null;src?.disconnect();analyser?.disconnect();src=analyser=null;
  if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});
  ctx=null;status(message,false,false)
 }
 function watchdog(){
  clearTimeout(watch);
  watch=setTimeout(()=>stop('Recording stalled. Check the input and try again.'),10000)
 }
 async function start(){
  if(ctx)return;
  const n=++generation;
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext){stop('Live input unavailable here. Open a WAV instead.');return}
  status('Waiting for microphone permission…',true,false);
  try{
   ctx=new AudioContext();
   const resumed=ctx.resume().catch(()=>null);
   const raw=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}});
   if(n!==generation){raw.getTracks().forEach(t=>t.stop());return}
   stream=raw;
   const track=stream.getAudioTracks()[0];
   track.onended=()=>{if(generation===n)stop('Input disconnected. Start again to reconnect.')};
   await resumed;
   if(n!==generation)return;
   if(ctx.state!=='running')throw Error();
   src=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();
   analyser.fftSize=8192;analyser.smoothingTimeConstant=.55;
   src.connect(analyser);
   if(ctx.audioWorklet&&window.AudioWorkletNode){
    try{
     await ctx.audioWorklet.addModule(new URL('./capture.mjs',import.meta.url));
     if(n!==generation)return;
     node=new AudioWorkletNode(ctx,'apparition-scope',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]});
     node.onprocessorerror=()=>{if(n===generation)stop('Capture stopped. Use a WAV for this comparison.')};
     node.port.onmessage=e=>{
      if(n!==generation||!session||e.data.id!==session.id)return;
      const {block,done}=e.data;watchdog();
      session.data.set(block,session.used);session.used+=block.length;
      progress(session.used/ctx.sampleRate,session.data.length/ctx.sampleRate);
      if(done){
       const {key,data}=session;session=null;clearTimeout(watch);
       take(key,data,ctx.sampleRate)
      }
     };
     src.connect(node);node.connect(ctx.destination)
    }catch{if(n!==generation)return;node?.disconnect();node=null}
   }
   const settings=track.getSettings?.()||{};
   const processed=['echoCancellation','autoGainControl','noiseSuppression'].some(k=>settings[k]);
   const bins=new Float32Array(analyser.frequencyBinCount);
   status('Live · '+ctx.sampleRate+' Hz'+(processed?' · device processing detected':'')+(node?'':' · spectrum only, import WAVs for takes'),true,!!node);
   const update=()=>{
    if(n!==generation)return;
    analyser.getFloatFrequencyData(bins);
    frame(logBands(bins,ctx.sampleRate/analyser.fftSize,80));
    timer=setTimeout(update,145)
   };
   update()
  }catch(e){
   if(n!==generation)return;
   stop(e.name==='NotAllowedError'?'Permission declined. You can still compare WAV files.':'Input unavailable. Check the microphone or use a WAV.')
  }
 }
 function record(key,seconds){
  if(!node||session||![2,5,10,15].includes(seconds))throw Error('Start the input and finish any current take first.');
  session={id:++serial,key,data:new Float32Array(seconds*ctx.sampleRate),used:0};
  watchdog();
  node.port.postMessage({id:serial,duration:seconds})
 }
 return {start,stop,record}
}
