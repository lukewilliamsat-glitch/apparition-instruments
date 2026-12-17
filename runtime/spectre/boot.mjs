// Only this small controller loads before the figure approaches the viewport.
const host=document.querySelector('.spectre');
if(host)start(host);
function start(host){
 const stage=host.closest('.rf-stage'),canvas=host.querySelector('canvas'),button=host.querySelector('button');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let active=false,visible=false,paused=false,failed=false,pending=false,gone=false;
 let frame=0,previous=0,time=0,mount=null,suspended=false;
 let x=0,y=0,px=0,py=0,progress=0,scroll=0,slow=0,frames=0;
 let quality=matchMedia('(max-width: 790px)').matches?1.45:1.85;
 function move(e){
  if(e.pointerType==='touch'||!active)return;
  const box=stage.getBoundingClientRect();
  px=2*(e.clientX-box.left)/box.width-1;
  py=2*(e.clientY-box.top)/box.height-1;
 }
 function measure(){
  if(!visible||!allowed()||paused)return;
  const box=stage.getBoundingClientRect();
  scroll=Math.max(0,Math.min(1,-box.top/box.height));
  stage.nextElementSibling?.style.setProperty('--signal-exit',(-85*scroll)+'%');
 }
 function resize(){
  if(!mount)return;
  const {width,height}=canvas.getBoundingClientRect();
  if(width>0&&height>0)mount.size(width,height,quality);
  measure();
  if(paused&&visible)draw();
 }
 function stop(){cancelAnimationFrame(frame);frame=previous=0;active=false}
 function fallback(){
  stop();host.classList.remove('is-live');button.hidden=true;
  stage.nextElementSibling?.style.removeProperty('--signal-exit');
  paused=false;button.classList.remove('paused');
  button.title='Pause animation';button.setAttribute('aria-label',button.title);
  mount?.dispose();mount=null;
 }
 function fail(){failed=true;fallback()}
 function draw(){
  try{mount.render(time,progress,x,y)}catch{fail()}
 }
 function tick(now){
  if(!active)return;
  const elapsed=previous?now-previous:0;
  if(elapsed>0&&elapsed<15.5){frame=requestAnimationFrame(tick);return}
  previous=now;
  const dt=Math.min(.06,elapsed/1000),ease=1-Math.exp(-dt*5);
  time+=dt;x+=(px-x)*ease;y+=(py-y)*ease;progress+=(scroll-progress)*Math.min(1,ease*1.9);
  if(++frames>5){
   slow=Math.max(0,slow+(elapsed>34?1:-.25));
   if(slow>12&&quality>.85){quality=Math.max(.85,quality-.5);slow=0;resize()}
  }
  draw();
  if(active){
   if(button.hidden){host.classList.add('is-live');button.hidden=false;}
   frame=requestAnimationFrame(tick);
  }
 }
 const allowed=()=>!failed&&!gone&&!reduced.matches&&!navigator.connection?.saveData;
 const running=()=>allowed()&&visible&&!paused&&!suspended&&!document.hidden;
 async function update(){
  if(!allowed()){fallback();return}
  if(!running()){stop();if(visible&&paused&&mount&&!document.hidden)draw();return}
  if(pending||active)return;
  if(!mount){
   pending=true;
   try{
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'});
    if(!gl||!gl.getExtension('EXT_color_buffer_float')){fail();return}
    const api=await import('./stage.mjs');
    mount=await api.mount(canvas,gl);
    if(!allowed()){fallback();return}
    resize();progress=scroll;
   }catch{fail();return}
   finally{pending=false}
  }
  if(running()){measure();active=true;frame=requestAnimationFrame(tick)}
 }
 if(!('IntersectionObserver' in window&&'ResizeObserver' in window))return;
 const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update()});
 view.observe(canvas);
 const dimensions=new ResizeObserver(resize);dimensions.observe(canvas);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail()});
 canvas.addEventListener('webglcontextrestored',()=>{failed=false;update()});
 stage.addEventListener('pointermove',move,{passive:true});
 stage.addEventListener('pointerleave',()=>{px=py=0});
 window.addEventListener('scroll',measure,{passive:true});
 document.addEventListener('visibilitychange',update);
 window.addEventListener('pageshow',()=>{suspended=false;update()});
 window.addEventListener('pagehide',event=>{
  suspended=true;stop();
  if(!event.persisted){gone=true;dimensions.disconnect();view.disconnect();fallback()}
 });
 button.addEventListener('click',()=>{
  paused=!paused;button.classList.toggle('paused',paused);
  button.title=paused?'Play animation':'Pause animation';
  button.setAttribute('aria-label',button.title);update();
 });
 reduced.addEventListener('change',update);
}
