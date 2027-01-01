import {studioTransfer} from '../listening-room/bridge.mjs?v=80a&cx=88';
import {signalLink} from '../listening-room/model.mjs?v=72a&cx=88';
import {defaults,finishes,tuningNames,bleeds,clean,parts,jump,parse,pluck,bands} from './bench-model.mjs?v=73a&cx=88';
import {createPlayer} from '../listening-room/strings.mjs?v=72a';
import {mountTrail} from './trail.mjs?v=73a&cx=88';
import {mountBook} from './notebook.mjs?v=255';
import {mountRack} from './rack.mjs?v=73a&cx=88';
import {mountInspector} from './inspect.mjs?v=73b';
const root=document.querySelector('#obs'),q=sel=>root.querySelector(sel),all=sel=>Array.from(root.querySelectorAll(sel));
const text=(id,value)=>{
 q('#ob-'+id).textContent=value;
 if(id==='hear'&&q('.ob-monitor'))q('.ob-monitor').textContent=/^(Sound unavailable|Check your sound|[AB] · )/.test(value)?value:'';
};
const num=i=>String(i+1).padStart(2,'0');
const player=createPlayer();
const stateFromLink=parse(location.hash);
let settings=stateFromLink?.state??defaults,string=stateFromLink?.index??5,side=stateFromLink?.side??'b';
let part=parts[0],face='front',inspection,trail,rack,timer,ticket=0;
const read=()=>({...settings});
const laterScroll=(el)=>{el.focus({preventScroll:true});el.scrollIntoView({block:'start',behavior:'instant'})};
function button(parent,label,handler){
 const el=document.createElement('button');el.type='button';el.setAttribute('aria-label',label);el.addEventListener('click',handler);q(parent).append(el);return el;
}
function pin(back,i,x,y){
 const p=parts[i],b=button(back?'#ob-rear-pins':'#ob-pins',num(i)+' · '+p.label,()=>select(p.id));
 b.title=p.label;b.className='ob-pin';b.dataset.part73=p.id;b.textContent=num(i);
 b.style.setProperty('--x',x+'%');b.style.setProperty('--y',y+'%');
}
[[55.05,20.54],[43.16,76.78],[12.11,46.13],[28.53,26.86],[79.37,18.96],[8.95,70.46]].forEach(([x,y],i)=>pin(false,i,x,y));
pin(true,1,73.55,22.1);pin(true,2,35.66,16.17);pin(true,3,43.42,47.73);
const names=['Pickup','Volume','Tone cap','Treble bleed','Selector','Jack'];
for(const [i,p] of parts.entries()){
 const b=button('#ob-parts',num(i)+' '+names[i]+(names[i]===p.label?'':' · '+p.label),()=>{
  select(p.id);
  if(q('.ob-field').getBoundingClientRect().top<65)laterScroll(q('#workbench'));
 });
 b.dataset.part73=p.id;
 const n=document.createElement('span');n.textContent=num(i)+' ';b.append(n,names[i]);
}
for(const [k,label] of Object.entries(finishes)){
 const b=button('.ob-swatches',label,()=>{apply({...settings,finish:k});if(face!=='front')view('front')});
 b.dataset.finish=k;b.title=label;b.style.setProperty('--chip',({honey:'#daa154',wine:'#9a2931',midnight:'#405679',jade:'#327867'})[k]);
}
function select(id){
 part=parts.find(p=>p.id===id)||parts[0];
 if(face==='back'&&!['volume','tone','bleed'].includes(part.id))view('front');
 text('num',num(parts.indexOf(part))+' / 06');text('part',part.title);text('spec',part.spec(settings));text('copy',part.body);
 const a=q('#ob-guide');a.textContent=part.action+' ↗';a.href='/luthier-hub/'+part.guide+'/';a.target='_blank';a.rel='noopener';
 for(const b of all('[data-part73]'))b.setAttribute('aria-pressed',String(b.dataset.part73===part.id));
 if(inspection)inspection.setPart(part.id);
}
function view(mode){
 if(inspection&&mode!=='specimen'){inspection.destroy();inspection=undefined}
 face=mode;q('.ob-field').dataset.face=face;
 for(const b of all('[data-view73]'))b.setAttribute('aria-pressed',String(b.dataset.view73===face));
 if(face==='back'){
  const pic=q('.ob-rear');if(!pic.getAttribute('src'))pic.src=pic.dataset.src;
  if(!['volume','tone','bleed'].includes(part.id))select('tone');
 }
 for(const k of ['front','back','specimen'])q(k==='specimen'?'#ob-inspect':'#ob-'+k).hidden=k!==face;
 if(mode==='specimen'&&!inspection)inspection=mountInspector(q('#ob-inspect'),part.id);
 q('#ob-turn span').textContent=face==='specimen'?'Back to guitar':'Inspect in 3D';
 q('#ob-turn svg').style.display=face==='specimen'?'none':'';
 text('figure',({front:'Fig. 01  /  Front',back:'Fig. 02  /  Reference',specimen:'Fig. 03  /  Reference'})[face]);
}
for(const b of all('[data-view73]'))b.addEventListener('click',()=>view(b.dataset.view73));
for(const b of all('[data-ob-step]'))b.addEventListener('click',()=>select(parts[(parts.indexOf(part)+Number(b.dataset.obStep)+parts.length)%parts.length].id));
q('#ob-turn').addEventListener('click',()=>{view(face==='specimen'?'front':'specimen');if(q('.ob-field').getBoundingClientRect().top<70)laterScroll(q('#workbench'))});
function urls(){
 const u=jump(settings,string,side);
 const transfer=studioTransfer(u.bench.slice(u.bench.indexOf('#')));
 const studio=q('#ob-studio'),forge=q('#ob-forge');
 if(studio&&transfer){studio.href=transfer.href;studio.textContent=transfer.label+' ↗'}
 q('#ob-room').href=u.room;
 forge.href=side==='a'?signalLink({...settings,cap:22,bleed:'none'}):u.forge;
 forge.textContent='Open '+side.toUpperCase()+' in Signal Forge ↗';
}
function stop(message){
 ticket++;clearTimeout(timer);player.stop();
 for(const b of all('[data-play73],[data-ostr-play]'))b.classList.remove('ob-ringing');
 text('hear',message||(settings.volume?'Ready to play. A has no treble bleed.':'Volume is at zero. Turn it up to hear a note.'));
}
async function play(channel){
 const t=++ticket;
 side=channel;urls();clearTimeout(timer);
 if(!settings.volume){stop();return}
 const {label,octave,hz,response}=pluck(settings,string,side);
 const output=side.toUpperCase()+' · '+label+octave+' · '+hz.toFixed(1)+' Hz';
 timer=setTimeout(()=>{if(t===ticket)text('hear','Check your sound settings.')},1400);
 try{
  if(!await player.play({hz,response})||ticket!==t)return;
  clearTimeout(timer);text('hear',output);
  for(const b of all('[data-play73],[data-ostr-play]'))b.classList.toggle('ob-ringing',(b.dataset.play73||b.dataset.ostrPlay)===side);
  timer=setTimeout(()=>{if(t===ticket)stop()},2520);
 }catch{if(t===ticket)stop('Sound unavailable here. You can still compare the response.')}
}
function meter(){
 const deltas=bands(settings);
 const fmt=d=>d===null?'—':Math.abs(d)<.05?'0.0':(d>0?'+':'')+d.toFixed(1);
 const box=q('#ob-bars');box.replaceChildren();
 box.setAttribute('aria-label',settings.volume?deltas.map(({delta,hz})=>hz+' Hz, '+fmt(delta)+' dB').join('. '):'Volume at zero, muted');
 for(const {hz,delta} of deltas){
  const cell=document.createElement('div'),bar=document.createElement('i'),value=document.createElement('b');
  const size=delta===null?0:Math.min(50,Math.abs(delta)*2.5);
  bar.style.setProperty('--depth',size+'%');
  bar.style.setProperty('--top',(delta>0?50-size:50)+'%');
  bar.style.setProperty('--bar',delta>0?'#81c9ba':'#e9bc7b');
  value.textContent=fmt(delta);value.style.color=delta<-.05?'var(--gold)':'var(--sea)';cell.className='ob-band';
  cell.append(value,bar,(hz>=1000?hz/1000+'k':hz)+' Hz');
  box.append(cell);
 }
 text('meter',settings.volume?'Δ dB':'Muted');
}
function sheet(){
 const box=q('#ob-sheet');box.replaceChildren();
 const append=(tag,value,p=box)=>{const e=document.createElement(tag);e.textContent=value;p.append(e);return e};
 append('strong','Apparition Instruments    /    Workshop record');
 append('h2','Guitar bench sheet');
 append('p','Guitar _____________________________________    Date _________________');
 const dl=append('dl','');
 for(const [k,v] of [
  ['Reference','HH single-cut · Modern wiring'],['Pickup','Neck humbucker · 8.2 kΩ / 4.5 H'],['Tuning',tuningNames[settings.tuning]],['Finish',finishes[settings.finish]],
  ['Neck volume · 500 kΩ',settings.volume+' / 10'],['Neck tone · 500 kΩ',settings.tone+' / 10'],['Tone capacitor',settings.cap+' nF'],['Treble bleed',bleeds[settings.bleed]],['Cable and input','500 pF · 1 MΩ']
 ]){append('dt',k,dl);append('dd',v,dl)}
 append('p','Modelled output change against 22 nF with no treble bleed at the same dial settings.');
 append('p',q('#ob-bars').getAttribute('aria-label'));
 append('strong','Measurements & listening notes');
 for(let i=0;i<5;i++)append('div','').className='line';
 append('p','Reference settings only. Measure your guitar and check component fit before ordering.');
}
function apply(raw,initial=false){
 const next=clean(raw);
 if(!initial)stop();
 const retune=initial||next.tuning!==settings.tuning;
 settings=next;
 for(const el of all('[data-field]')){
  const key=el.dataset.field;el.value=settings[key];
  if(el.type==='range'){
   const dial=el.closest('.ob-dial');
   dial.style.setProperty('--dial',(settings[key]*27-135)+'deg');dial.style.setProperty('--fill',settings[key]*10+'%');
   dial.querySelector('output').value=el.value;
  }
 }
 for(const b of all('[data-finish]'))b.setAttribute('aria-pressed',String(b.dataset.finish===settings.finish));
 q('.ob-instrument').dataset.stain=settings.finish;text('finish',finishes[settings.finish]);
 if(retune){
  const sel=q('#ob-string');sel.replaceChildren();
  for(let i=0;i<6;i++){
   const p=pluck(settings,i,'b');
   sel.add(new Option((i+1)+' · '+p.label+p.octave,i));
  }
 }
 q('#ob-string').value=String(string);
 text('spec',part.spec(settings));
 if(!settings.volume)text('hear','Volume is at zero. Turn it up to hear a note.');
 else if(!initial)text('hear','Both circuits share the dial settings. A has no treble bleed.');
 meter();urls();sheet();trail?.refresh();
}
for(const el of all('[data-field]'))el.addEventListener(el.type==='range'?'input':'change',()=>{
 const k=el.dataset.field;
 apply({...settings,[k]:['volume','tone','cap'].includes(k)?Number(el.value):el.value});
});
for(const face of all('.ob-dial-face')){
 const input=face.closest('label').querySelector('input');
 let grip;
 face.title='Drag up or down to adjust';
 face.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||grip)return;
  e.preventDefault();input.focus({preventScroll:true});face.setPointerCapture(e.pointerId);
  grip={id:e.pointerId,x:e.clientX,y:e.clientY,v:Number(input.value)};
 });
 face.addEventListener('pointermove',e=>{
  if(!grip||e.pointerId!==grip.id)return;
  const x=e.clientX-grip.x,y=grip.y-e.clientY;
  const v=Math.max(0,Math.min(10,grip.v+Math.round((Math.abs(y)>Math.abs(x)?y:x)/9)));
  if(v!==Number(input.value)){input.value=String(v);input.dispatchEvent(new Event('input',{bubbles:true}))}
 });
 face.addEventListener('lostpointercapture',()=>{grip=undefined});
 face.addEventListener('click',e=>e.preventDefault());
}
q('#ob-string').addEventListener('change',e=>{string=+e.target.value;stop();urls()});
q('#ob-stop').addEventListener('click',()=>stop());
for(const b of all('[data-play73]'))b.addEventListener('click',()=>play(b.dataset.play73));
q('#ob-reset').addEventListener('click',()=>{string=5;side='b';apply(defaults);select('pickup');view('front')});
q('#ob-print').addEventListener('click',()=>{stop();sheet();window.print()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
window.addEventListener('pagehide',e=>{stop();if(!e.persisted){inspection?.destroy();player.dispose().catch(()=>{})}});
apply(settings,true);select('pickup');view('front');
trail=mountTrail(q('#signal-trail'),{read,apply:s=>apply(s),select,play});
const monitor=document.createElement('div');monitor.className='ob-monitor';
q('[data-ostr-tutor]').append(monitor);
const notebook=q('#tone-notebook');
if(notebook)mountBook(notebook,{read,tryControls:(s,letter)=>{
 side='b';view('front');apply(s);
 text('hear','Comparison '+letter+' is on the B controls. Your saved guitar is unchanged.');
 const bench=q('#workbench');bench.tabIndex=-1;bench.focus({preventScroll:true});laterScroll(bench);
}});
rack=mountRack(q('#my-guitars'),{read,notebook,apply:s=>{view('front');apply(s);laterScroll(q('#workbench'))}});
for(const b of all('[data-ob-save]'))b.addEventListener('click',()=>{stop();rack.save()});
window.addEventListener('hashchange',()=>{
 const link=parse(location.hash);if(!link)return;
 side=link.side;string=link.index;apply(link.state);view('front');laterScroll(q('#workbench'));
});
