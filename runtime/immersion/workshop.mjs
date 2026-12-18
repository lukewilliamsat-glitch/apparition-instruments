const $=s=>document.querySelector(s);
const page=$('.vc-workshop'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const steps=[
 ['The neck pickup’s hot lead feeds lug 3 of the volume pot.',29,32],
 ['The wiper on lug 2 sends the signal on. The tone capacitor branches from lug 3.',53,56],
 ['In the neck position, the toggle connects the neck volume control to the output.',80,29],
 ['The signal reaches the jack tip. The sleeve connects to ground.',80,74]
];
let focus=-1;
function group(selector,act){
 const group=$(selector),buttons=[...group.querySelectorAll('button')];
 for(const [i,b] of buttons.entries())b.addEventListener('click',()=>{
  buttons.forEach(el=>el.setAttribute('aria-pressed',String(b===el)));act(i,b)
 });
 group.hidden=false;
}
group('.im-path',i=>{
 const [description,x,y]=steps[i],spot=$('.im-spot');
 focus=i;$('.im-path p').textContent=description;
 spot.style.setProperty('--px',x+'%');spot.style.setProperty('--py',y+'%');spot.hidden=false;
});
group('.im-zoom',(_,b)=>{
 const crop=$('.im-crop'),title=b.textContent;
 crop.dataset.view=b.dataset.zoom;
 $('.im-blueprint b').textContent=title;
 crop.firstElementChild.alt=title+' · modern Les Paul wiring diagram';
});
const reports=__TRACES__,volume=$('#im-volume');
function adjust(){
 const data=reports.find(row=>row.volume===volume.valueAsNumber);if(!data)return;
 for(const selector of ['.im-curve','.im-glow'])$(selector).setAttribute('d',data.path);
 $('.im-under').setAttribute('d',data.path+'L600 240H0Z');
 $('.im-marker').setAttribute('cy',data.py);
 $('#im-gain').textContent=data.volume;
 $('#im-knob').textContent=data.volume+' / 10';
 $('#im-level span').textContent=data.db.replace('-','−');
 $('#im-analyse').setAttribute('href',data.url);
 volume.setAttribute('aria-valuetext',data.volume+' out of 10');
}
volume.addEventListener('input',adjust);volume.addEventListener('change',adjust);
window.addEventListener('pageshow',adjust);adjust();$('.im-mixer').hidden=false;

// All four plates share a single renderer, camera and lighting rig. Other plates
// show their own local render, including before an asynchronous mount resolves.
const clamp=v=>Math.max(-1,Math.min(v,1));
const scenes=[...document.querySelectorAll('[data-scene]')].map(el=>({
 host:el,box:el.querySelector('.sp-window'),section:el.closest('section'),button:el.querySelector('.sp-pause')
}));
const canvas=$('.spectre canvas'),rail=$('.im-rail'),paper=$('.im-page'),plot=$('.im-lab'),hub=$('.im-notes'),ribbon=$('.im-interlude');
let rig,active=-1,wanted=-1,raf=0,measureFrame=0,time=0,last=0,busy=false,broken=false,lost=false,paused=false,suspended=false;
let tx=0,ty=0,x=0,y=0,travel=0,goal=0,dims,frames=0,slow=0,grade=innerWidth<790?1.45:1.85;
const emphasis=[0,0,0,0];
const permitted=()=>!reduced.matches&&!navigator.connection?.saveData&&!broken&&!lost;
const visible=()=>!suspended&&!document.hidden;
const running=()=>rig&&active>=0&&!paused&&visible()&&permitted();
function stop(){cancelAnimationFrame(raf);last=raf=0}
function detach(){
 stop();if(active>=0)scenes[active].host.classList.remove('is-live');
 active=-1;dims=null;
}
function controls(){
 page.classList.toggle('im-still',paused||!permitted());
 for(const s of scenes){
  const {button}=s;
  button.hidden=!rig||!permitted()||!!s.unavailable;
  button.title=paused?'Play workshop motion':'Pause workshop motion';
  button.setAttribute('aria-label',button.title);button.classList.toggle('paused',paused);
 }
}
function release(){
 detach();const old=rig;rig=null;
 for(const s of scenes){s.load=null;s.ready=false;s.unavailable=false}
 controls();old?.dispose();
}
function fail(){broken=true;release()}
function size(){
 const b=scenes[active].box.getBoundingClientRect();
 if(!b.width||!b.height)return;
 const token=[b.width,b.height,grade,devicePixelRatio].join('/');
 if(dims!==token){rig.size(b.width,b.height,grade);dims=token;return true}
}
function draw(){
 try{rig.render(active,time,travel,x,y,emphasis)}
 catch{fail();return}
 scenes[active].host.classList.add('is-live');
}
function tick(now){
 raf=0;if(!running())return;
 const ms=last?now-last:0;
 if(ms===0||ms>=15.4){
  last=now;const dt=Math.min(.064,ms/1000),ease=1-Math.exp(-dt*6);
  time+=dt;x+=(tx-x)*ease;y+=(ty-y)*ease;travel+=(goal-travel)*Math.min(1,ease*1.66);
  for(let i=0;i<4;i++)emphasis[i]+=((focus===i?1:0)-emphasis[i])*ease;
  if(++frames>5){
   slow=Math.max(0,slow+(ms>34?1:-.27));
   if(slow>11&&grade>.85){grade=Math.max(.85,grade-.5);slow=0;size()}
  }
  draw();
 }
 if(running())raf=requestAnimationFrame(tick);
}
function step(el){
 const r=el.getBoundingClientRect();
 return clamp((innerHeight-r.height-2*r.top)/(innerHeight+r.height));
}
function measure(){
 measureFrame=0;
 if(!visible()){stop();return}
 if(!permitted()){
  for(const el of [paper,plot,hub,rail,ribbon])el.removeAttribute('style');
  if(rig)release();return;
 }
 let next=-1,best=0;
 for(const [i,{box}] of scenes.entries()){
  const rect=box.getBoundingClientRect();
  const overlap=Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top);
  if(overlap<=1)continue;
  const score=overlap/Math.min(innerHeight,rect.height)+(active===i?.08:0);
  if(score>best){best=score;next=i}
 }
 wanted=next;
 if(!paused){
  const h=scenes[0].section.getBoundingClientRect();
  rail.style.setProperty('--spark',Math.min(0,Math.max(-105,105*h.top/h.height))+'%');
  paper.style.setProperty('--tilt',(step(paper.parentElement)*5).toFixed(2)+'deg');
  hub.style.setProperty('--shift',(-step(hub)*22).toFixed(1)+'px');
  ribbon.style.setProperty('--line',(step(ribbon)*-93).toFixed(2));
  plot.style.setProperty('--scope',(50+step(plot)*100).toFixed(1)+'%');
  if(next>=0)goal=next===0?Math.max(0,Math.min(1,-h.top/h.height)):step(scenes[next].box);
 }
 if(next<0){detach();return}
 if(!rig){if(!busy)enable();return}
 // Leave each local poster visible during decoding. A missing model only
 // affects its own presentation, never the pickup, tools or navigation.
 if(next&&!scenes[next].ready){
  const s=scenes[next],owner=rig;
  detach();
  if(s.unavailable||s.load||paused)return;
  s.load=owner.prepare(next).then(()=>{
   if(owner!==rig)return;
   s.ready=true;requestMeasure();
  }).catch(()=>{
   if(owner!==rig)return;
   s.unavailable=true;controls();
  });
  return;
 }
 if(active!==next){
  detach();active=next;travel=paused?0:goal;x=y=tx=ty=0;
  scenes[next].box.append(canvas);
 }
 let changed;try{changed=size()}catch{fail();return}
 if(paused){stop();if(changed)draw();return}
 if(!raf)raf=requestAnimationFrame(tick);
}
function requestMeasure(){if(!measureFrame)measureFrame=requestAnimationFrame(measure)}
async function enable(){
 busy=true;
 try{
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'});
  if(!gl||!gl.getExtension('EXT_color_buffer_float')){fail();return}
  const module=await import('./gallery.mjs?v=sv6');
  if(!permitted()||!visible()||wanted<0)return;
  rig=await module.mount(canvas,gl);
  if(!permitted()){release();return}
  controls();measure();
 }catch{fail()}
 finally{busy=false}
}
for(const [i,{section,button}] of scenes.entries()){
 section.addEventListener('pointermove',e=>{
  if(paused||active!==i||e.pointerType==='touch')return;
  const r=section.getBoundingClientRect();
  tx=clamp(2*(e.clientX-r.left)/r.width-1);ty=clamp(2*(e.clientY-r.top)/r.height-1);
 });
 section.addEventListener('pointerleave',()=>{tx=ty=0});
 button.addEventListener('click',()=>{
  paused=!paused;controls();
  if(paused)stop();else requestMeasure();
 });
}
function motionChange(){
 if(!permitted()){paused=false;release()}
 controls();requestMeasure();
}
reduced.addEventListener('change',motionChange);
navigator.connection?.addEventListener?.('change',motionChange);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;release()});
canvas.addEventListener('webglcontextrestored',()=>{lost=broken=false;motionChange()});
window.addEventListener('pagehide',e=>{suspended=true;stop();if(!e.persisted)release()});
window.addEventListener('pageshow',()=>{suspended=false;requestMeasure()});
document.addEventListener('visibilitychange',()=>{if(!visible())stop();else requestMeasure()});
window.addEventListener('scroll',requestMeasure,{passive:true});
window.addEventListener('resize',requestMeasure);
if('ResizeObserver' in window){
 const resize=new ResizeObserver(requestMeasure);for(const {section} of scenes)resize.observe(section);resize.observe(plot);
}
motionChange();
