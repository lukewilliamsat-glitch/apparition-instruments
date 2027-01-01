
import {$,btn,esc,select,actions,tell,printPage,download} from '../ui.mjs';
import {connect,csv,table} from '../connect.mjs';
import {analyse,readWave,balance,logBands} from './analysis.mjs';
import {inputMeter} from './mic.mjs';
const root=$('#lab'),ctx=connect(),data={},seq={A:0,B:0},keys=['A','B'];
const fmt=v=>v.toFixed(1),two=v=>v.toFixed(2),paint=k=>k==='A'?'#efc785':'#9de6d6';
const each=()=>keys.filter(k=>data[k]);
root.innerHTML=`<div class="wide">
<section class="box folio"><div class="line"><span class="stamp">01 / Live spectrum</span><span id="signal" class="mono">Input off</span></div>
<div class="gridpaper"><svg width="100%" viewBox="0 0 660 222" aria-label="Input spectrum. Start input to display live levels." role="img">
 <g font-size="12" fill="#d7d2c0">${[0,25,50,75,100].map((v,i)=>`<text x="2" y="${17+43*i}">${-v}</text><path d="M38 ${13+43*i}H654" stroke="#41483e"/>`).join('')}
 <text x="38" y="212">25 Hz</text><text x="342" y="212" text-anchor="middle">log frequency</text><text id="high" x="654" y="212" text-anchor="end">12 kHz</text></g>
 <path id="bars" fill="#a3dfc5" d="M38 185H654v1H38Z"/></svg></div>
 <div class="line"><span class="measure" id="max">— dB</span><small id="reading">Strongest live band</small></div>
 <div class="actions">${btn('start','Start input','','primary')}${btn('stop','Stop microphone')}</div>
 <p id="status" role="status">Microphone access is optional. The monitor has no speaker output. Switching tabs stops the input.</p>
 <small>Audio stays in this tab. Only the calculations are retained here. Clear the results or leave the page to discard them. Project versions include summary figures only.</small></section>
<section class="box stack"><div><span class="stamp">02 / Takes</span><h2>Compare two takes</h2></div>
 <div class="pair">${select('seconds','Record time',{2:'2 s',5:'5 s',10:'10 s',15:'15 s'},5)}${select('channel','WAV channel',{mix:'Mix',left:'Left',right:'Right'},'mix')}</div>
 ${keys.map((k,i)=>`<div class="instrument"><div class="line"><b class="${i?'mint':'gold'}">Take ${k}</b><small id="label${k}">Empty</small></div>
 <div class="actions">${btn('record','Record '+k,k)}${btn('import','Open WAV '+k,k)}</div>
 <input hidden id="file${k}" type="file" accept=".wav,audio/wav" aria-label="WAV for take ${k}"></div>`).join('')}
 <small>WAV · mono or stereo · 0.4–16 seconds · up to 32 MB. Record or import again to replace a take.</small>
 <div class="actions">${btn('clear','Clear both')}</div></section></div>
 <div id="results"></div>
 <div class="tools-grid"><article class="box"><span class="stamp">Balance</span><h3>Neck against bridge</h3><p>Keep the input, gain, pick and note the same. Record the neck in A and bridge in B. Repeat several times. Automatic gain and compression can mask real differences.</p></article>
 <article class="box"><span class="stamp">Sustain</span><h3>Let a note ring</h3><p>Use one clean note with no effects. Let it decay without muting. We time a 20 dB fall from the loudest 40 ms window, held for four windows.</p></article>
 <article class="box"><span class="stamp">Noise</span><h3>Listen between notes</h3><p>Mute the strings for a separate take. Compare the 50 and 60 Hz families with nearby frequencies. Playing a note can create the same peaks.</p>
 <a href="/lab/reference/">Open diagnostics →</a></article></div>`;
const buttons=k=>[...root.querySelectorAll('button[data-do="'+k+'"]')];
let live=false,ready=false,busy=false,opening=false;
function controls(){
 buttons('start')[0].disabled=live;
 buttons('stop')[0].disabled=!live;
 buttons('record').forEach(b=>b.disabled=!ready||busy||opening);
 buttons('import').forEach(b=>b.disabled=busy||opening);
}
const gap=()=>balance(data.A,data.B);
function summary(){
 const v=gap();
 return v==null?(each().length<2?'Add a second take to compare.':'Balance unavailable. Check for clipping or very low level.'):'B is '+(Math.abs(v)<.05?'level with A':fmt(Math.abs(v))+' dB '+(v>0?'above':'below')+' A')+' · peak RMS'
}
const dec=t=>t.peak< -90?'Too quiet':t.decay!=null?two(t.decay)+' s':'No held fall in '+two(t.observed)+' s';
const row=k=>{const t=data[k];return [k,t.source,t.rate,two(t.length),fmt(t.raw),fmt(t.rms),fmt(t.peak),dec(t),t.dominant?fmt(t.dominant):'—',t.hot?'Check level':'—']};
const head=['Take','Input','Hz','Time · s','Peak','RMS','Peak RMS','20 dB fall','Peak · Hz','Clipping'];
function report(){
 const tracks=each();
 const bands=data[tracks[0]].bands.map((b,i)=>[b.hz,...tracks.flatMap(k=>{
  const {above,high}=data[k].bands[i];
  return [fmt(high),fmt(above)]
 })]);
 return `<h2>${summary()}</h2>
 ${table(head,tracks.map(row),'Take levels · dBFS')}
 <p>Peak RMS is the loudest 40 ms. The strongest spectral peak need not be the fundamental. Near-full-scale samples flag possible clipping. Timing is approximate.</p>
 ${table(['Hz',...tracks.flatMap(k=>[k+' · dBFS',k+' · Δ dB'])],bands,'Possible hum · band peak and rise above adjacent bins')}
 <small>Windowed spectrum around the loudest frame. ${tracks.map(k=>k+' · '+two(data[k].step)+' Hz per bin').join(' / ')}. A peak alone cannot identify the source of noise.</small>`
}
function wave(){
 const tracks=each(),span=Math.max(...tracks.map(k=>data[k].length));
 const trace=tracks.map((k,i)=>{
  const t=data[k],y=60+119*i;
  const d=t.windows.map(w=>`M${40+w.t*650/span} ${y-48*Math.min(1,w.hi)}V${y-48*Math.max(-1,w.lo)}`).join('');
  const path=t.windows.map((w,j)=>`${j?'L':'M'}${40+w.t*650/span} ${y+46-Math.max(0,w.level+80)}`).join('');
  return `<text x="8" y="${y+5}" fill="${paint(k)}">${k}</text><path d="M40 ${y}H690" stroke="#6a685d"/>
  <path d="${d}" stroke="${paint(k)}" stroke-width="2" opacity=".7"/>
  <path d="${path}" fill="none" stroke="#fff4da" stroke-width="1.6"/>`
 }).join('');
 return `<div class="gridpaper"><svg width="100%" viewBox="0 0 710 ${tracks.length*119+24}" role="img" aria-label="Waveform peaks with RMS envelopes aligned at the start of each take.">
 ${trace}<g fill="#efdec3" font-size="12"><text x="40" y="${tracks.length*119+16}">0 s</text><text x="690" text-anchor="end" y="${tracks.length*119+16}">${two(span)} s</text></g></svg></div>`
}
function render(){
 for(const k of keys)$('#label'+k).textContent=data[k]?two(data[k].length)+' s · '+fmt(data[k].peak)+' dBFS':'Empty';
 $('#results').innerHTML=each().length?`<section class="box"><span class="stamp">03 / Waveform &amp; level</span>${wave()}
 <small>Vertical strokes show sample peaks by window. The pale trace is window RMS, from −80 to 0 dBFS. Both takes use the same axes.</small>
 <div class="actions">${btn('print','Print report')}${btn('export','Analysis CSV')}${ctx.button||''}</div>${report()}</section>`:'';
 controls()
}
function take(key,samples,rate,source='Mic'){
 busy=false;controls();
 try{
  data[key]={...analyse(samples,rate),source};render();
  tell('Take '+key+' analysed. '+summary())
 }catch(e){tell(e.message)}
}
const idle=()=>{$('#max').textContent='— dB';$('#reading').textContent='Strongest live band';$('#bars').setAttribute('d','M38 185H654v1H38Z')};
const mic=inputMeter({
 status(message,on,capture){
  live=on;ready=capture;busy=false;
  $('#status').textContent=message;$('#signal').textContent=live?'Input requested':'Input off';
  if(!live)idle();controls()
 },
 frame(bands){
  const high=bands.reduce((a,b)=>a.value>b.value?a:b);
  $('#max').textContent=high.value<=-100?'< −100 dB':fmt(high.value)+' dB';
  $('#reading').textContent=high.value<=-100?'Waiting for signal':'Strongest band from '+Math.round(high.hz)+' Hz';
  $('#bars').setAttribute('d',bands.map(({value},i)=>`M${38+i*7.7} 185v-${1.72*Math.max(.4,Math.min(100,value+100))}h5.8V185Z`).join(''));
  if(!busy)$('#signal').textContent='Live spectrum'
 },
 progress(t,end){$('#signal').textContent='Recording · '+fmt(t)+' / '+end+' s'},
 take
});
function clear(){
 mic.stop();opening=false;
 for(const k of keys){seq[k]++;delete data[k];$('#file'+k).value=''}
 $('.paper')?.remove();render()
}
for(const k of keys)$('#file'+k).onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||busy||opening)return;
 const id=++seq[k];opening=true;controls();
 try{
  if(file.size>32*1024**2)throw Error('Choose a WAV no larger than 32 MB.');
  const channel=$('[name=channel]').value;
  const buf=await file.arrayBuffer();if(id!==seq[k])return;
  const {data:samples,rate,source}=readWave(buf,channel);
  take(k,samples,rate,source)
 }catch(err){if(id===seq[k])tell(err.message)}finally{if(id===seq[k]){opening=false;controls()}}
};
actions(root,{
 start(){return mic.start()},stop(){mic.stop()},
 record(k){mic.record(k,+$('[name=seconds]').value);busy=true;controls()},
 import(k){$('#file'+k).click()},clear,
 print(){printPage('Audio comparison',report())},
 export(){
  const rows=[['Audio lab',summary()],head,...each().map(row)];
  for(const k of each()){
   const t=data[k];rows.push([],['Take',k],['Time s','Minimum','Maximum','RMS dBFS']);
   for(const w of t.windows)rows.push([w.t,w.lo,w.hi,w.level]);
   rows.push([],['Frequency Hz','Peak dBFS','Rise over neighbours dB']);
   for(const b of t.bands)rows.push([b.hz,b.high,b.above]);
   rows.push([],['Window start',t.start,'Duration',t.duration],['Band lower Hz','Level dBFS']);
   for(const b of logBands(t.bins,t.step,300))rows.push([b.hz,b.value])
  }
  download('apparition-takes.csv',csv(rows),'text/csv')
 },
 checkpoint(){ctx.save({},'Audio comparison',summary()+' · '+each().map(k=>k+' · '+fmt(data[k].peak)+' dBFS peak RMS, decay '+dec(data[k])).join(' / '))}
});
controls();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&live)mic.stop('Input stopped when this tab was hidden.')});
window.addEventListener('pagehide',clear);
