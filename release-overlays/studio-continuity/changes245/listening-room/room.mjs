import {presets,pitch,circuit,gainFor,db,sweep,signalLink,explain} from './model.mjs?v=72a&cx=88';
import {createPlayer} from './strings.mjs?v=245';
import {studioTransfer} from './bridge.mjs?v=80a&cx=88';
const root=document.getElementById('room');
const q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s));
const keys=all('.keys button'),mixer=all('.shared input,.edit select'),slots=all('[data-slot]'),examples=all('[data-preset]');
const player=createPlayer(()=>{stop();q('#speaker').textContent='Audio interrupted. Tap a string to play again.'});
let loops,live,fromLoops=false;
let selected=0,slot='a',ticket=0,timeout,timer,settings,curves;
const parts=()=>({tone:+q('#tone').value,volume:+q('#volume').value,bleed:q('#bleed').value,cap:parseInt(q('#cap').value,10)});
const note=i=>pitch(q('#tuning').value,i);
let shareGeneration=0,resetCaption;
const bridge=q('#lr-bridge'),studio=q('#lr-studio'),spec=q('#lr-spec');
function updateBridge(fragment){
 if(!bridge||!studio||!spec)return;
 const transfer=studioTransfer(fragment);
 bridge.hidden=!transfer||root.classList.contains('lr-masked');
 if(!transfer){studio.removeAttribute('href');return}
 if(studio.getAttribute('href')===transfer.href)return;
 studio.href=transfer.href;
 bridge.dataset.side=transfer.side;
 studio.querySelector('span').textContent=transfer.label;
 spec.textContent=transfer.detail;
}
function clearShare(){
 const bench=q('#to-bench');
 const stain=new URLSearchParams(location.search).get('finish');
 const finish=['honey','wine','midnight','jade'].includes(stain)?stain:'honey';
 if(settings){
  const fragment='#bench1/'+finish+'/'+comparison().slice(9);
  if(bench)bench.href='/workshop/'+fragment;
  updateBridge(fragment);
 }
 shareGeneration++;
 clearTimeout(resetCaption);
 q('#manual').hidden=true;
 q('#manual').value='';
 q('#shared').textContent='';
 q('#share').textContent='Copy comparison link';
}
function mark(noteIndex){
 selected=noteIndex;
 clearShare();
 const n=note(selected);
 q('#now').textContent=n.label+n.octave+'  ·  '+n.hz.toFixed(1)+' Hz';
 keys.forEach((key,index)=>{
  const t=note(index);
  key.querySelector('b').textContent=t.label;
  key.setAttribute('aria-label','Pluck string '+(index+1)+', '+t.label+t.octave);
  key.classList.toggle('chosen',index===selected);
 });
}
function stop(){
 ticket++;clearTimeout(timeout);clearTimeout(timer);player.stop();root.classList.remove('playing');
 for(const key of keys)key.classList.remove('ring');
 q('#speaker').textContent=settings?.volume===0?'Volume is at zero':'Ready to play';
}
async function pick(i,side){
 loops?.stop();
 clearTimeout(timeout);clearTimeout(timer);
 const id=++ticket;slot=side;mark(i);
 for(const b of slots)b.setAttribute('aria-pressed',String(b.dataset.slot===slot));
 for(const k of keys)k.classList.remove('ring');
 const target=keys[i],speaker=q('#speaker');
 if(!settings.volume){stop();return;}
 const {hz,label,octave}=note(i);
 const response=gainFor(curves[side]);
 try{
  timer=setTimeout(()=>{if(id===ticket)speaker.textContent='Check your sound settings';},1500);
  if(!await player.play({hz,response})||ticket!==id)return;
  clearTimeout(timer);
  root.classList.add('playing');
  target.classList.add('ring');
  speaker.textContent=side.toUpperCase()+' · '+label+octave+' ringing';
  timeout=setTimeout(()=>{if(ticket===id)stop()},2520);
 }catch{
  if(id!==ticket)return;
  stop();speaker.textContent='Sound unavailable in this browser';
 }
}
const ns='http://www.w3.org/2000/svg',plot=q('#plot72');
function add(tag,attrs,text){
 const el=document.createElementNS(ns,tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
 if(text!==undefined)el.textContent=text;
 plot.append(el);return el;
}
const x=f=>43+467*Math.log10(f/20)/3,y=v=>12+(12-Math.max(-60,Math.min(12,v)))*1.94;
for(const v of [0,-20,-40,-60]){
 add('line',{x1:43,x2:510,y1:y(v),y2:y(v),class:'grid'});
 add('text',{x:33,y:y(v)+4,'text-anchor':'end'},v);
}
for(const f of [20,100,1000,5000,20000]){
 add('line',{x1:x(f),x2:x(f),y1:12,y2:152,class:'grid'});
 add('text',{x:x(f),y:175,'text-anchor':'middle'},f<1000?f:f/1000+'k');
}
const paths=['a','b'].map(s=>add('path',{class:s,fill:'none'}));
const vline=add('line',{y1:8,y2:152,class:'marker'});
const dots=['a','b'].map(s=>add('circle',{class:s,r:4.6}));
function probe(){
 clearShare();
 const input=q('#inspect'),hz=20*1000**(input.value/1000);
 const val=[curves.a,curves.b].map(c=>db(c,hz));
 vline.setAttribute('x1',x(hz));vline.setAttribute('x2',x(hz));
 dots.forEach((dot,i)=>{dot.setAttribute('cx',x(hz));dot.setAttribute('cy',y(val[i]))});
 const freq=hz>=1000?(hz/1000).toFixed(2)+' kHz':hz.toFixed(0)+' Hz';
 const diff=val[1]-val[0],change=(diff>=.05?'+':'')+(Math.abs(diff)<.05?'0.0':diff.toFixed(1))+' dB';
 const values='A  '+val[0].toFixed(1)+' dB    /    B  '+val[1].toFixed(1)+' dB';
 q('#delta').textContent=settings.volume?'B − A   '+change:'Muted';
 q('#readings').textContent=settings.volume?values:'Both circuits silent';
 q('.probe output').textContent=freq;
 input.style.setProperty('--fill',(Number(input.value)/10)+'%');
 input.setAttribute('aria-valuetext',freq+', '+q('#readings').textContent);
}
function update(){
 if(settings)stop();
 settings=parts();curves={a:circuit(settings,'a'),b:circuit(settings,'b')};
 for(const [i,state] of [curves.a,curves.b].entries()){
  const d=sweep(state).map(({frequency,current},j)=>(j?'L':'M')+x(frequency).toFixed(2)+' '+y(current).toFixed(2)).join('');
  paths[i].setAttribute('d',d);
 }
 for(const el of all('.control input')){
  el.parentNode.querySelector('output').textContent=el.value;
  el.style.setProperty('--fill',(el.value*10)+'%');
 }
 for(const el of examples)el.setAttribute('aria-pressed',String(Object.entries(presets[el.dataset.preset]).every(([k,v])=>settings[k]===v)));
 q('#handoff').href=signalLink(settings);
 q('#listen').textContent=explain(settings);
 if(!settings.volume)q('#speaker').textContent='Volume is at zero';
 else if(q('#speaker').textContent==='Volume is at zero')q('#speaker').textContent='Ready to play';
 probe();
 if(!fromLoops)syncRoom();
}
function preset(name){
 const c=presets[name];
 for(const k of ['volume','tone','bleed','cap'])q('#'+k).value=c[k]+(k==='cap'?' nF':'');
 update();
}
keys.forEach((key,i)=>key.addEventListener('click',()=>pick(i,slot)));
slots.forEach(el=>el.addEventListener('click',()=>pick(selected,el.dataset.slot)));
for(const el of mixer)el.addEventListener(el.matches('input')?'input':'change',update);
examples.forEach(el=>el.addEventListener('click',()=>preset(el.dataset.preset)));
q('#reset').addEventListener('click',()=>{
 loops?.stop();q('#tuning').value='standard';slot='a';q('#inspect').value='725';mark(0);
 slots.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.slot===slot)));
 preset('rollback');
});
q('#inspect').addEventListener('input',probe);
q('#tuning').addEventListener('change',()=>{stop();mark(selected);syncRoom()});
q('#mute').addEventListener('click',stop);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){stop();return}
 if(!(e.target instanceof Element)||!e.target.closest('.deck')||e.defaultPrevented||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.target.isContentEditable||e.target.closest('input,select,textarea,dialog,[role="dialog"]'))return;
 if(/^[1-6]$/.test(e.key)&&!document.querySelector('#mobile-nav:not([hidden])')){e.preventDefault();pick(Number(e.key)-1,slot);}
});
document.addEventListener('freeze',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
window.addEventListener('pagehide',e=>{stop();if(!e.persisted)player.dispose().catch(()=>{})});
// The fragment carries only bounded instrument values. Restoring a comparison is silent.
function comparison(){
 const {volume,tone,cap,bleed}=settings;
 return '#listen1/'+[q('#tuning').value,selected+1,slot,volume,tone,cap,bleed,q('#inspect').value].join('/');
}
function restore(){
 const match=/^#listen1\/(standard|half|whole|cSharp|cStandard|bStandard|dropD|dropCs|dropC|dropB|dropA|openC|openD|openG|dadgad)\/([1-6])\/([ab])\/(10|[0-9])\/(10|[0-9])\/(10|15|22|33|47)\/(none|prs|cap|duncan)\/(1000|[1-9]?[0-9]{1,2})$/.exec(location.hash);
 if(!match)return;
 loops?.stop();
 const [,tuning,index,side,volume,tone,cap,bleed,inspect]=match;
 q('#tuning').value=tuning;
 q('#inspect').value=inspect;
 q('#volume').value=volume;
 q('#tone').value=tone;
 q('#cap').value=cap+' nF';
 q('#bleed').value=bleed;
 slot=side;
 for(const b of slots)b.setAttribute('aria-pressed',String(b.dataset.slot===slot));
 mark(Number(index)-1);
 update();
}
q('#share').addEventListener('click',async()=>{
 clearShare();
 const id=shareGeneration,url=location.origin+'/listening-room/'+comparison();
 try{
  await navigator.clipboard.writeText(url);
  if(id!==shareGeneration)return;
  q('#share').textContent='Link copied';
  q('#shared').textContent='Comparison link copied';
  resetCaption=setTimeout(clearShare,2800);
 }catch{
  if(id!==shareGeneration)return;
  const manual=q('#manual');
  manual.value=url;manual.hidden=false;manual.focus();manual.select();
  q('#shared').textContent='Copy the selected comparison link';
 }
});
update();mark(0);restore();
window.addEventListener('hashchange',restore);

// The original instrument remains playable if the optional loop player fails.
function syncRoom(){
 if(!loops)return;
 for(const item of [...live.dials,...live.options])item.value=settings[item.key];
 live.tuning=q('#tuning').value;
 live.side=slot==='a'?0:1;
 loops.sync();
}
function markSide(side){
 slot=side?'b':'a';
 live.side=side;
 for(const b of slots)b.setAttribute('aria-pressed',String(b.dataset.slot===slot));
 clearShare();
}
function chooseMode(useLoops){
 stop();loops.stop();loops.resetTest();
 if(useLoops)syncRoom();
 q('.deck').hidden=useLoops;q('#lr-player').hidden=!useLoops;
 q('[data-loops]').setAttribute('aria-pressed',String(useLoops));
 q('[data-strings]').setAttribute('aria-pressed',String(!useLoops));
 root.classList.toggle('lr-on',useLoops);
}
async function addLoops(){
 try{
  const {mountDeck}=await import('./player.mjs?v=79a&cx=88');
  const inputs=[['volume','Volume'],['tone','Tone']];
  live={
   title:'Neck humbucker',tuning:q('#tuning').value,side:slot==='a'?0:1,
   dials:inputs.map(([key,label])=>({key,label,value:settings[key]})),
   options:[
    {key:'bleed',label:'B · Treble bleed',value:settings.bleed,values:{none:'None',prs:'180 pF',cap:'1 nF',duncan:'1 nF ∥ 150 kΩ'}},
    {key:'cap',label:'B · Tone cap',value:settings.cap,values:Object.fromEntries([10,15,22,33,47].map(n=>[n,n+' nF']))}
   ],
   set(key,value){
    q('#'+key).value=key==='cap'?value+' nF':String(value);
    fromLoops=true;
    try{update()}finally{fromLoops=false}
   },
   blind(hidden){
    root.classList.toggle('lr-masked',hidden);
    if(bridge)bridge.hidden=hidden||!studio?.hasAttribute('href');
   },
   select:markSide,
   retune(value){q('#tuning').value=value;mark(selected)},
   read(){
    const bleed={none:'No bleed',prs:'180 pF',cap:'1 nF',duncan:'1 nF ∥ 150 kΩ'};
    const b=bleed[settings.bleed]+' · '+settings.cap+' nF';
    return {labels:['Stock · 22 nF',b],topic:'',
     curves:[curves.a,curves.b].map(c=>Array.from({length:301},(_,k)=>db(c,20*10**(k/100)))),
     hint:!settings.volume?'Both circuits are muted. Raise the volume.':settings.volume===10&&settings.cap===22?'At full volume a treble bleed makes no difference. Roll back to 6.':settings.cap!==22?'Turn down the tone to hear the difference between the capacitors.':'A has no treble bleed. Turn down the volume and listen to the pick attack.'};
   }
  };
  loops=mountDeck(q('#lr-player'),live);
  q('[data-loops]').addEventListener('click',()=>chooseMode(true));
  q('[data-strings]').addEventListener('click',()=>chooseMode(false));
  q('.lr-modes').hidden=false;
  chooseMode(!root.classList.contains('playing')&&!q('.deck').contains(document.activeElement));
 }catch{q('#lr-player').hidden=true;q('.deck').hidden=false}
}
addLoops();
