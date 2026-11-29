const root=document.querySelector('#ph-home');
const $=selector=>root.querySelector(selector);
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const chapters=[...root.querySelectorAll('.chapter')];
const motion=$('#ph-motion'), header=document.querySelector('.site-header');
let paused=reduced.matches, scene=null, active=-1, signal=true, responseModules=null;
let queued=false, visible=true, starting=false, failed=false, layoutStart=0, travel=1;
const clamp=value=>Math.max(0,Math.min(1,value));
const milestones=[0,.28,.84,.96];

function measure(){
  const height=Math.ceil(header.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--ph-header',height+'px');
  layoutStart=root.getBoundingClientRect().top+scrollY-height;
  travel=Math.max(1,root.offsetHeight-$('.ph-viewport').offsetHeight);
  progress();
}
function applyMotion(){
  motion.setAttribute('aria-pressed',String(paused));
  motion.textContent=paused?'Enable motion':'Pause motion';
  scene?.setPaused(paused,reduced.matches);
}
motion.addEventListener('click',()=>{paused=!paused;applyMotion();});
reduced.addEventListener('change',()=>{paused=reduced.matches;applyMotion();});

async function response(){
  try{
    responseModules??=Promise.all([
      import('/electronics/response/engine.mjs?build=sentinel77a-c1'),
      import('/electronics/response/circuits.mjs?build=sentinel77a-c1')
    ]);
    const [engine,circuits]=await responseModules;
    const volume=Number($('#ph-volume').value);
    const points=engine.frequencyResponse({...circuits.defaults,volume,
      toneCap:Number($('#ph-cap').value),type:$('#ph-bleed').value},121);
    const path=points.map((point,index)=>{
      const x=12+Math.log10(point.frequency/20)/3*376;
      const y=15+(Math.max(-40,Math.min(5,point.current))-5)/-45*72;
      return (index?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
    }).join(' ');
    if(/NaN/.test(path))throw Error('Invalid response');
    $('#ph-response-line').setAttribute('d',path);
    $('#ph-response-line').dataset.calculated='true';
    $('#ph-response-status').textContent='Modelled electrical response · volume '+volume+'/10';
  }catch{$('#ph-response-status').textContent='Open Signal Forge for the complete analysis.';}
}
function updateSignal(){
  const volume=Number($('#ph-volume').value);
  $('#ph-volume-value').value=String(volume);
  scene?.setSignal(signal,volume);
  response();
}
for(const id of ['volume','cap','bleed'])$('#ph-'+id).addEventListener('input',updateSignal);
$('#ph-signal-switch').addEventListener('click',()=>{
  signal=!signal;
  $('#ph-signal-switch').setAttribute('aria-pressed',String(signal));
  $('#ph-signal-switch').textContent=signal?'Signal illumination on':'Signal illumination off';
  scene?.setSignal(signal,Number($('#ph-volume').value));
});
const notes={pot:'CTS 500 kΩ controls · stamped metal and phenolic construction',
  '715':'CDE 715P · 0.022 µF · formed, insulated leads',
  wire:'Cloth-covered common ground · soldered case connections'};
for(const button of root.querySelectorAll('[data-part]'))button.addEventListener('click',()=>{
  for(const other of root.querySelectorAll('[data-part]'))other.setAttribute('aria-pressed',String(other===button));
  $('#ph-part-note').textContent=notes[button.dataset.part];
  scene?.inspect(button.dataset.part);
});
$('#ph-volume').addEventListener('input',()=>scene?.inspect('pot'));
$('#ph-cap').addEventListener('input',()=>scene?.inspect('715'));
$('#ph-bleed').addEventListener('input',()=>scene?.inspect('bleed'));
$('#ph-stage').addEventListener('keydown',event=>{
  if(['ArrowLeft','ArrowRight'].includes(event.key)){
    event.preventDefault();
    scene?.rotate(event.key==='ArrowLeft'?-.2:.2);
  }
});
function progress(){
  queued=false;
  const p=clamp((scrollY-layoutStart)/travel);
  const box=root.getBoundingClientRect();
  visible=box.bottom>header.getBoundingClientRect().bottom&&box.top<innerHeight;
  scene?.setVisible(visible);
  scene?.setProgress(p*3);
  const index=p<.2?0:p<.8?1:p<.9?2:3;
  if(index!==active){
    active=index;
    root.dataset.chapter=String(index);
    chapters.forEach((chapter,i)=>{chapter.classList.toggle('active',i===index);chapter.inert=!failed&&i!==index;});
    root.querySelectorAll('.ph-chapter-nav a').forEach((link,i)=>{
      if(i===index)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    $('#ph-status').textContent=['I / THE VOID','II / THE ASSEMBLY','III / SIGNAL FORGE','IV / THE REVELATION'][index];
    if(index===2)response();
  }
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(progress);}}
addEventListener('scroll',schedule,{passive:true});
addEventListener('resize',measure);
new ResizeObserver(measure).observe(header);
function jump(p){
  scrollTo({top:layoutStart+p*travel,behavior:reduced.matches?'instant':'smooth'});
}
for(const [index,link] of [...root.querySelectorAll('.ph-chapter-nav a')].entries())link.addEventListener('click',event=>{
  if(failed)return;
  event.preventDefault();jump(milestones[index]);
});
$('.descend').addEventListener('click',event=>{if(!failed){event.preventDefault();jump(.28);}});
for(const link of root.querySelectorAll('[href="#range"]'))link.addEventListener('click',event=>{
  event.preventDefault();
  const target=document.querySelector('#range');
  target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:'instant',block:'start'});
});
function fallback(){
  failed=true;root.dataset.state='fallback';
  $('.ph-fallback').hidden=false;
  chapters.forEach(chapter=>chapter.inert=false);
  scene?.setVisible(false);
  motion.disabled=true;
}
async function start(){
  if(starting)return;
  starting=true;
  try{
    const {createScene,preloadSpecimen}=await import('./scene.bundle.mjs');
    await preloadSpecimen();
    scene=createScene($('#ph-world'),{onReady:()=>{root.dataset.state='ready';},
      onError:fallback});
    if(!scene)throw Error('Rendering unavailable');
    applyMotion();scene.setVisible(visible);measure();
  }catch{fallback();measure();}
}
new IntersectionObserver(entries=>{
  visible=entries.some(entry=>entry.isIntersecting);
  scene?.setVisible(visible);
  if(visible&&!starting){
    if('requestIdleCallback' in window)requestIdleCallback(start,{timeout:700});
    else setTimeout(start,100);
  }
},{rootMargin:'100px'}).observe(root);
applyMotion();measure();
