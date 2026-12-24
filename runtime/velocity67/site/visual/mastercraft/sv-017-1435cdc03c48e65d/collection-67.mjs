// One viewport owns the WebGL context. All other views remain useful as posters.
const page=document.querySelector('.mc-collection'),dialog=page.querySelector('dialog');
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=document.createElement('canvas');
canvas.setAttribute('aria-hidden','true');
const plates=[...page.querySelectorAll('.mc-view')].map(el=>({
 el,box:el.querySelector('.mc-window'),id:el.dataset.view,desired:0,angle:0,
 pause:el.querySelector('.mc-pause')
}));
const [hero,guitar,detail]=plates;
const markers=[...hero.el.querySelectorAll('.mc-arrows g')].map(g=>{
 const path=g.querySelector('path'),circle=g.querySelector('circle');
 return {path,circle,base:path.getAttribute('d').split('L')[0],home:[circle.getAttribute('cx'),circle.getAttribute('cy')]};
});
function pins(coords){
 for(const [i,{path,circle,base,home}] of markers.entries()){
  const [u,v]=coords?.[i]||home;
  path.setAttribute('d',base+'L'+u+' '+v);
  circle.setAttribute('cx',u);circle.setAttribute('cy',v);
 }
}
let selected,active,rig,loading,paused=false,broken=false,lost=false,frozen=false;
let raf=0,sample=0,last=0,time=1.3,scroll=0,x=0,y=0,aimX=0,aimY=0,quality=innerWidth<790?1.4:1.75,slow=0;
// Keep the real stills and both view switches available even on constrained devices.
let manualStart=/^(slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType) || (navigator.deviceMemory||8)<=2;
let gl,firstFrame,forceMotion=false;
const pending=new Map(),ready=new Set(),failed=new Set();
const permitted=()=>!calm.matches&&!navigator.connection?.saveData&&!broken&&!lost;
const visible=()=>!frozen&&!document.hidden;
const limit=v=>Math.min(1,Math.max(0,v));
function cancelReveal(){
 if(!firstFrame)return;
 cancelAnimationFrame(firstFrame.raf);
 if(firstFrame.sync)gl.deleteSync(firstFrame.sync);
 firstFrame=null;
}
function stop(){
 cancelAnimationFrame(raf);raf=last=0;
}
function detach(){
 stop();cancelReveal();active?.el.classList.remove('mc-live');active=null;
 canvas.remove();x=y=aimX=aimY=0;
 pins();hero.el.classList.toggle('mc-labelled',!!hero.manual&&hero.desired===1);
}
function controls(){
 for(const p of plates){
  p.pause.hidden=!permitted()||(!manualStart&&(!rig||!ready.has(p.id)));
  p.pause.setAttribute('aria-label',manualStart||paused?'Play motion':'Pause motion');
  p.pause.classList.toggle('mc-play',manualStart||paused);
 }
}
function release(){
 detach();const old=rig;rig=null;
 ready.clear();failed.clear();pending.clear();controls();old?.dispose();
}
function fail(){broken=true;release()}
function request(){if(!sample)sample=requestAnimationFrame(measure)}
function size(){
 const {width,height}=active.box.getBoundingClientRect();
 const ratio=Math.min(devicePixelRatio||1,quality,1440/width);
 if(width&&height&&(Math.round(width*ratio)!==canvas.width||Math.round(height*ratio)!==canvas.height)){cancelReveal();rig.size(width,height,ratio);return true}
}
// A render call only queues GPU work. Leave the poster visible until the first
// frame completes, polling without blocking, and never queue a backlog of draws.
function reveal(){
 if(active.el.classList.contains('mc-live'))return;
 const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
 if(!sync)return fail();
 gl.flush();
 const frame=firstFrame={sync,raf:0};
 function poll(){
  if(firstFrame!==frame)return;
  if(!visible()||!permitted()){cancelReveal();return}
  const state=gl.clientWaitSync(sync,0,0);
  if(state===gl.TIMEOUT_EXPIRED){frame.raf=requestAnimationFrame(poll);return}
  cancelReveal();
  if(state===gl.WAIT_FAILED||gl.isContextLost())return fail();
  active.el.classList.add('mc-live');
  canvas.style.opacity='1';
  request();
 }
 frame.raf=requestAnimationFrame(poll);
}
function draw(){
 if(firstFrame)return;
 try{
  const positions=rig.render(active.id,{t:time,x,y,s:scroll,amount:active.angle,q:quality<1?.52:quality<1.6?.79:1});
  if(active===hero){
   hero.el.classList.toggle('mc-labelled',!!positions&&hero.manual);
   if(positions&&hero.manual)pins(positions);
  }
  reveal();
 }catch{fail()}
}
function tick(now){
 raf=0;
 if(!active||paused||!permitted()||!visible())return;
 const elapsed=last?now-last:0;
 if(!elapsed||elapsed>29){
  last=now;
  const dt=Math.min(.085,elapsed/1000),ease=1-Math.exp(-dt*6);
  time+=dt;x+=(aimX-x)*ease;y+=(aimY-y)*ease;
  const diff=active.desired-active.angle;
  active.angle=Math.abs(diff)<.0001?active.desired:active.angle+Math.sign(diff)*Math.min(Math.abs(diff),elapsed*(active===guitar?.00094:.00148));
  slow=Math.max(0,slow+(elapsed>56?1:-.45));
  if(slow>4&&quality>.95){quality=Math.max(.95,quality-.35);slow=0;size()}
  draw();
 }
 if(active&&!paused&&!firstFrame)raf=requestAnimationFrame(tick);
}
const afterPaint=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
const idle=()=>new Promise(done=>{
 if(window.requestIdleCallback)window.requestIdleCallback(done,{timeout:1000});
 else setTimeout(done,80);
});
function inView(p){
 if(!p||p!==selected||!permitted()||!visible())return false;
 const b=p.box.getBoundingClientRect();
 return b.width>0&&b.bottom>0&&b.top<innerHeight;
}
async function enable(){
 if(loading||manualStart)return;
 const view=selected,poster=view.box.querySelector('img');
 loading=true;
 try{
  // Never make the catalogue, purchase links or the static preview wait for WebGL.
  if(poster?.decode)await poster.decode().catch(()=>{});
  await afterPaint();
  if(!forceMotion)await idle();
  if(!inView(view))return;
  gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power',failIfMajorPerformanceCaveat:!forceMotion});
  if(!gl&&!forceMotion){manualStart=true;controls();return}
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))return fail();
  const {mount}=await import('./showroom.mjs');
  if(inView(view)){rig=mount(canvas,gl);request()}
 }catch{fail()}
 finally{
  loading=false;
  if(view!==selected&&selected)request();
 }
}
function prepare(id){
 if(pending.has(id)||failed.has(id))return;
 const owner=rig;
 pending.set(id,owner.prepare(id).then(()=>{
  if(owner===rig)ready.add(id);
 }).catch(()=>{if(owner===rig)failed.add(id)}).finally(()=>{
  if(owner===rig){pending.delete(id);controls();request()}
 }));
}
function measure(){
 sample=0;
 if(!visible()){stop();return}
 if(!permitted()){if(rig)release();return}
 let next=null,best=0;
 for(const p of dialog.open?[detail]:[hero,guitar]){
  const r=p.box.getBoundingClientRect(),overlap=Math.min(r.bottom,innerHeight)-Math.max(0,r.top);
  if(!r.width||overlap<2)continue;
  const score=overlap/Math.min(innerHeight,r.height)+(p===active ? .07 : 0);
  if(score>best){next=p;best=score}
 }
 selected=next;
 if(!next){detach();return}
 if(!rig){try{enable()}catch{fail()}return}
 if(active!==next){
  detach();
  if(!ready.has(next.id)){prepare(next.id);return}
  active=next;canvas.style.opacity='0';next.box.append(canvas);next.angle=next.desired;
 }
 if(!paused){
  const r=active.box.getBoundingClientRect();
  scroll=active===hero?limit(-r.top/r.height):0;
  // A short reveal on the first downward scroll. The customer's choice always wins.
  if(active===hero&&!hero.manual){
   const travel=limit((scrollY-12)/(r.height*.64));
   hero.desired=Math.sin(travel*Math.PI)**2*.82;
  }
 }
 let resized;try{resized=size()}catch{return fail()}
 if(paused){stop();if(!active.el.classList.contains('mc-live')||resized)draw()}else if(!raf)raf=requestAnimationFrame(tick);
}
for(const p of plates){
 p.el.addEventListener('pointermove',e=>{
  if(paused||p!==active||e.pointerType==='touch')return;
  const b=p.box.getBoundingClientRect();
  aimX=limit((e.clientX-b.left)/b.width)*2-1;
  aimY=limit((e.clientY-b.top)/b.height)*2-1;
 });
 p.el.addEventListener('pointerleave',()=>{if(active===p)aimX=aimY=0});
 p.pause.addEventListener('click',()=>{
  if(manualStart){
   manualStart=false;forceMotion=true;controls();request();return;
  }
  paused=!paused;
  if(paused){
   stop();
   if(active){active.angle=active.manual?active.desired:0;draw()}
  }
  controls();request();
 });
 if(p===detail)continue;
 const group=p.el.querySelector('.mc-switch'),buttons=[...group.children];
 const img=p.box.querySelector('img'),initial={src:img.src,alt:img.alt};
 buttons.forEach((btn,i)=>btn.addEventListener('click',()=>{
  p.manual=true;p.desired=i;
  if(p===hero&&active!==hero)hero.el.classList.toggle('mc-labelled',!!i);
  for(const item of buttons)item.setAttribute('aria-pressed',String(item===btn));
  img.src=i?group.dataset.other:initial.src;
  img.alt=i?group.dataset.alt:initial.alt;
  if(paused&&active===p){p.angle=i;draw()}
  request();
 }));
 p.el.querySelector('.mc-tools').hidden=false;
}
if(typeof dialog.showModal==='function'){
 for(const b of page.querySelectorAll('.mc-loupe')){
  b.hidden=false;
  b.addEventListener('click',()=>{
   detail.id=b.dataset.model;
   const img=b.parentNode.querySelector('img').cloneNode();
   img.loading='eager';detail.box.replaceChildren(img);
   dialog.querySelector('h3').textContent=b.dataset.title;
   dialog.querySelector('p').textContent=b.dataset.detail;
   dialog.showModal();controls();request();
  });
 }
 dialog.addEventListener('close',()=>{if(active===detail)detach();request()});
 dialog.addEventListener('click',event=>{
  const b=dialog.getBoundingClientRect();
  if(event.target===dialog&&(event.clientX<b.left||event.clientY<b.top||event.clientX>b.right||event.clientY>b.bottom))dialog.close();
 });
}
function policy(){
 if(!permitted())release();
 controls();request();
}
calm.addEventListener('change',policy);
navigator.connection?.addEventListener?.('change',policy);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;release()});
canvas.addEventListener('webglcontextrestored',()=>{broken=lost=false;policy()});
window.addEventListener('pagehide',e=>{frozen=true;stop();if(!e.persisted)release()});
window.addEventListener('pageshow',()=>{frozen=false;request()});
document.addEventListener('visibilitychange',()=>visible()?request():stop());
window.addEventListener('scroll',request,{passive:true});
window.addEventListener('resize',request);
if('ResizeObserver' in window){
 const observer=new ResizeObserver(request);
 for(const p of plates)observer.observe(p.box);
}
policy();
