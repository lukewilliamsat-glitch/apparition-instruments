import {readLaunch,readState,link,retune,describe,point,windowFor,pitch,hz,digits,blank,
 tunings,SCALES,CHORDS,noteName} from './map.mjs?v=85a&cx=88';
import {hear,silence} from './reference.mjs?v=85a';
import {renderPrint} from './print.mjs?v=85a';

const shortNames={melodicMinor:'Melodic minor ↑',m7b5:'Half-dim. 7th',mMaj7:'Minor maj7',phrygianDominant:'Phrygian dom.',lydianDominant:'Lydian dom.',madd9:'Minor add9'};
const el=id=>document.getElementById('fb-'+id);
const range=(length,first=0)=>Array.from({length},(_,i)=>i+first);
const choices=(list,format=x=>x)=>list.map(v=>new Option(format(v),v));
const pressed=(node,yes)=>node.setAttribute('aria-pressed',String(yes));
const tuningOptions=()=>tunings.map(t=>new Option(t.label,t.id));
const cell=(i,f)=>el('map').querySelector('[data-i="'+i+'"][data-f="'+f+'"]');
const shapeText=shape=>shape.map(n=>n??'×').join(' · ');

export function mount(){
 let refreshStudy,returnMap;
 let s=readLaunch(location.search),model,frame,selected=null,history=[],previousWidth=0,copyId=0;
 const map=el('map'),results=el('results');
 const init=()=>{el('share').disabled=el('print').disabled=false;el('app').hidden=false;el('loading').hidden=true};
 const tell=message=>{el('feedback').textContent=message};
 const remember=()=>{history.push({...s,shape:s.shape.slice()});if(history.length>40)history.shift()};
 function reset(){
  silence();selected=null;copyId++;tell('');el('manual').hidden=true;el('sound').textContent='';
 }
 function syncFields(){
  for(const field of ['tuning','capo','frets','a4'])el(field).value=s[field];
  for(const field of ['left','flats'])el(field).value=Number(s[field]);
  const scale=s.mode==='scale',editing=s.mode==='identify';
  document.querySelectorAll('#fb [data-mode]').forEach(b=>pressed(b,b.dataset.mode===s.mode));
  for(const name of ['root-box','kind-box'])el(name).hidden=editing;
  el('edit').hidden=el('intro').hidden=!editing;
  el('controls').classList.toggle('editing',editing);
  el('undo').disabled=!history.length;
  el('root').replaceChildren(...choices(range(12),n=>noteName(n,s.flats)));
  el('root').value=scale?s.key:s.root;
  el('kind-label').textContent=scale?'Scale':'Chord';
  el('kind').replaceChildren(...(scale?SCALES:CHORDS).map(v=>new Option(shortNames[v.id]||v.label,v.id)));
  el('kind').value=scale?s.scale:s.quality;
  el('title').textContent=model.title;
  el('tones').replaceChildren(...model.names.map((v,i)=>{
   const t=document.createElement('span');t.textContent=v;
   const sub=document.createElement('small');sub.textContent=model.symbols[i];
   t.append(sub);return t;
  }));
  const relative=s.degrees&&model.symbols.length>0;
  pressed(el('notes'),!relative);pressed(el('degrees'),relative);
  el('degrees').disabled=!model.symbols.length;
  const params=new URLSearchParams(location.search),rig=params.get('rig');
  const context=params.get('guitar')===s.guitar&&rig?.length<=7200&&/^rs1\.[A-Za-z0-9_-]+$/.test(rig)?'&rig='+rig:'';
  el('studio').href='/workshop/studio/?guitar='+s.guitar+'&t='+s.tuning+context;
  el('tuner').href='/workshop/studio/?guitar='+s.guitar+'&tune='+s.tuning+'&a4='+s.a4+context+'#guitar-tuner';
  el('lab').href='/workshop/studio/?guitar='+s.guitar+'&setup='+s.tuning+context+'#setup-lab';
  el('lab').textContent='Compare '+model.tuning+' in Setup Lab ↗';
 }
 function drawBoard(){
  const width=map.clientWidth;
  previousWidth=width;
  const slots=Math.max(4,Math.min(12,Math.floor((width-56)/46)));
  frame=windowFor(s.start,s.capo,s.frets,slots);
  const {first,last,count}=frame;
  const list=[s.capo,...range(count,first)];
  map.classList.toggle('mirror',s.left);
  el('window').textContent='Frets '+first+'–'+last;
  el('back').disabled=first===s.capo+1;el('next').disabled=last===s.frets;
  el('start').replaceChildren(...choices(range(s.frets-count+1-s.capo,s.capo+1),n=>'Frets '+n+'–'+(n+count-1)));
  el('start').value=first;
  // Use flatter spacing on a phone so every visible fret is a usable touch target.
  const columns=list.map((f,i)=>i===0?'var(--zero)':(count<8?1:1.025**(count-i)).toFixed(3)+'fr');
  map.style.gridTemplateColumns=(s.left?columns.reverse():columns).join(' ');
  if(s.left)list.reverse();
  const current=document.activeElement?.closest('#fb-map button');
  let tab=current&&list.includes(+current.dataset.f)?[+current.dataset.i,+current.dataset.f]:
    selected&&list.includes(selected.f)?[selected.i,selected.f]:[0,s.capo];
  const fragment=document.createDocumentFragment();
  for(const f of list){
   const atNut=f===s.capo,octave=f%12===0;
   const col=document.createElement('div');
   col.className=atNut?'fb-nut':'fb-fret';
   if(!atNut&&(octave||[3,5,7,9].includes(f%12)))col.classList.add(octave?'octave':'inlaid');
   const n=document.createElement('small');
   n.textContent=atNut?s.capo?'C'+s.capo:'Open':String(f);
   n.setAttribute('aria-hidden','true');col.append(n);
   for(let i=5;i>=0;i--){
    const p=point(model,i,f),b=document.createElement('button'),dot=document.createElement('span');
    const mute=model.shape?.[i]===null;
    b.type='button';b.dataset.i=i;b.dataset.f=f;
    b.tabIndex=tab[0]===i&&tab[1]===f?0:-1;
    b.classList.toggle('marked',p.marked);b.classList.toggle('tonic',p.marked&&p.root);
    if(p.marked||atNut||selected?.i===i&&selected.f===f)dot.textContent=p.marked&&s.degrees&&p.symbol?p.symbol:p.name;
    if(dot.textContent.length>2)dot.className='compact';
    if(atNut){
     const key=document.createElement('small');key.textContent=(mute?'×':String(6-i))+' ';
     b.append(key);
    }
    b.append(dot);
    if(s.mode==='chord'&&p.symbol&&!p.marked&&!atNut&&!dot.textContent){
     dot.textContent=s.degrees?p.symbol:p.name;dot.classList.add('guide');
    }
    const description='String '+(6-i)+', '+(atNut?(s.capo?'capo '+s.capo:'open'):'fret '+f)+', '+pitch(p.midi,s.flats)+
     (p.root?', root':p.symbol?', degree '+p.symbol:'')+(p.marked?', marked':'')+(mute?', muted string':'');
    const visible=(atNut?(mute?'×':String(6-i))+' ':'')+dot.textContent;
    b.setAttribute('aria-label',(visible.trim()&&!description.includes(visible.trim())?visible.trim()+' · ':'')+description);
    if(s.mode==='identify')pressed(b,p.marked);
    if(selected?.i===i&&selected.f===f)b.classList.add('probe');
    col.append(b);
   }
   fragment.append(col);
  }
  map.replaceChildren(fragment);
  if(current)cell(...tab)?.focus({preventScroll:true});
 }
 function soundNotes(){
  if(selected)return [model.open[selected.i]+selected.f];
  return model.shape?.flatMap((f,i)=>f===null?[]:[model.open[i]+f])||[];
 }
 function readout(){
  const sound=soundNotes();
  el('hear').disabled=!sound.length;
  el('hear').querySelector('span').textContent=sound.length>1?'Hear chord':'Hear note';
  let text='';
  if(selected){
   const {i,f}=selected,p=point(model,i,f);
   text=[pitch(p.midi,s.flats),hz(p.midi,s.a4).toFixed(1)+' Hz','String '+(6-i),
    f===s.capo?(f?'Capo '+f:'Open'):'Fret '+f,p.root?'Root':p.symbol?'Degree '+p.symbol:s.mode==='scale'?'Outside scale':''].filter(Boolean).join('   ·   ');
  }else if(model.shape){
   text='6 → 1   '+digits(model.shape)+(s.capo?'   ·   Capo '+s.capo:'')+'   ·   × mute';
  }else text='Double ring = root. Tap any fret to check its pitch.';
  el('readout').textContent=text;
 }
 function diagram(v){
  // Standard six-column chord box. The numbers below remain physical frets.
  const stops=v.shape.filter(f=>f>s.capo),first=Math.max(s.capo+1,Math.max(...stops)-3);
  const x=i=>s.left?90-i*15:15+i*15;
  let lines='';
  for(let i=0;i<5;i++)lines+='<path d="M15 '+(20+15*i)+'h75"/>';
  for(let i=0;i<6;i++)lines+='<path d="M'+x(i)+' 20v60"/>';
  if(first===s.capo+1)lines+='<path d="M15 20h75" stroke-width="3"/>';
  let marks='';
  v.shape.forEach((f,i)=>{
   if(f===null||f===s.capo)marks+='<text x="'+x(i)+'" y="13">'+(f===null?'×':'○')+'</text>';
   else marks+='<circle cx="'+x(i)+'" cy="'+(27.5+15*(f-first))+'" r="5.5" fill="'+(point(model,i,f).root?'#eabc74':'currentColor')+'"/>';
  });
  return '<svg viewBox="0 0 105 86" aria-hidden="true"><g stroke="currentColor" opacity=".62">'+lines+'</g><g text-anchor="middle" fill="currentColor" font-size="13">'+marks+'</g></svg><small>Fret '+first+' · Bass '+model.names[model.intervals.indexOf((v.bass-model.root+12)%12)]+'</small>';
 }
 function showResults(){
  const {shape,choices,solutions,triads}=model;
  let html='';
  if(s.mode==='scale'){
   if(triads.length)html='<div class="fb-result-title"><h3>Chords in this key</h3><p>Choose a triad to see its shapes.</p></div><div class="fb-triads">'+
    triads.map((a,i)=>'<button data-triad="'+i+'"><small>'+a.roman+'</small>'+a.label+'</button>').join('')+'</div>';
   else html='<h3>Explore the scale</h3><p>Find the gold root on each string, then compare the same note one octave up, 12 frets higher.</p>';
  }else if(s.mode==='chord'){
   html='<div class="fb-result-title"><h3>Chord shapes</h3><button id="fb-modify">Edit this shape →</button></div><p>Filled dots show the selected shape. Faint notes are other chord tones. Read each box from string 6 to 1 and count from the nut. Check the reach on your guitar.</p>'+
    '<div class="fb-shapes">'+choices.map((v,i)=>'<button data-choice="'+i+'" aria-label="'+digits(v.shape)+' · Shape '+(i+1)+', from string 6 to 1, '+v.shape.map(n=>n??'mute').join(', ')+'" aria-pressed="'+(i===model.index)+'">'+diagram(v)+'<b>'+digits(v.shape)+'</b></button>').join('')+'</div>';
   if(!choices.length)html='<p>No compact shape found. Try another capo position.</p>';
  }else{
   html='<div class="fb-result-title"><h3>Exact matches</h3><p>'+(solutions.length?'Choose a name for other ways to play it.':'')+'</p></div>';
   html+=solutions.length?'<div class="fb-matches">'+model.matches.map((m,i)=>'<button data-match="'+i+'">'+m+' ↗</button>').join('')+'</div>':
    '<p>'+(shape.some(f=>f!==null)?'No exact match in the chord library. '+shape.flatMap((f,i)=>f===null?[]:[pitch(model.open[i]+f,s.flats)]).join(' · '):'Choose notes on the fretboard or use All open.')+'</p>';
  }
  results.innerHTML=html;
  const move=!!shape&&shape.some(f=>f!==null);
  el('transfer').hidden=!move;
  if(move){
   const old=el('target').value;
   el('target').replaceChildren(...tuningOptions().filter(o=>o.value!==s.tuning));
   el('target').value=old&&old!==s.tuning?old:s.tuning==='dropC'?'standard':'dropC';
   preview();
  }
 }
 function preview(){
  const {blocked,moved}=retune({...s,shape:model.shape},el('target').value);
  el('apply').disabled=!moved;
  el('preview').textContent=moved?'6 → 1    '+shapeText(moved)+'   ·   Check the stretch before playing.':
   'Out of range on '+(blocked.length===1?'string ':'strings ')+blocked.join(', ')+'. No notes moved.';
 }
 function render(follow=false){
  model=describe(s);
  if(s.mode==='chord')s.index=model.index;
  if(follow&&model.shape){
   const stops=model.shape.filter(f=>f>s.capo);
   s.start=stops.length?Math.min(...stops):s.capo+1;
  }
  syncFields();drawBoard();showResults();readout();refreshStudy?.();
 }
 function move(start){
  copyId++;tell('');el('manual').hidden=true;
  selected=null;silence();readout();s.start=start;drawBoard();s.start=frame.first;refreshStudy?.();
 }
 function showNeck(){
  el('brief').scrollIntoView({block:'start',behavior:'instant'});
  map.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
 }
 el('tuning').replaceChildren(...tuningOptions());
 el('capo').replaceChildren(...choices(range(13),n=>n?'Fret '+n:'None'));
 el('a4').replaceChildren(...choices(range(21,430),n=>n+' Hz'));
 init();
 el('options').onclick=()=>{
  const settings=el('settings');settings.hidden=!settings.hidden;
  el('options').setAttribute('aria-expanded',String(!settings.hidden));
 };
 for(const btn of document.querySelectorAll('#fb [data-mode]'))btn.onclick=()=>{
  if(s.mode===btn.dataset.mode)return;
  reset();
  if(btn.dataset.mode==='chord'&&s.mode==='scale'){
   s.root=s.key;s.quality=model.triads[0]?.quality||(model.intervals.includes(4)?'major':'minor');s.index=0;
  }
  s.mode=btn.dataset.mode;s.start=s.capo+1;render(true);
 };
 for(const key of ['left','flats','a4','frets','tuning','capo','kind','root'])el(key).onchange=event=>{
  const value=event.target.value,scale=s.mode==='scale';
  reset();
  if(['frets','tuning','capo'].includes(key)){
   remember();s[key]=key==='tuning'?value:Number(value);s.start=s.capo+1;s.index=0;
   const invalid=s.shape.some(f=>f!==null&&(f<s.capo||f>s.frets));
   if(invalid){
    s.shape=s.shape.map(f=>f!==null&&(f<s.capo||f>s.frets)?null:f);
    tell('Notes outside the new fret range were muted. Use Undo in Identify to restore them.');
   }
  }else if(key==='kind'){s[scale?'scale':'quality']=value;s.index=0}
  else if(key==='root'){s[scale?'key':'root']=Number(value);s.index=0}
  else s[key]=key==='a4'?Number(value):value==='1';
  render(['tuning','kind','root','capo','frets'].includes(key));
 };
 for(const k of ['notes','degrees'])el(k).onclick=()=>{copyId++;tell('');el('manual').hidden=true;s.degrees=k==='degrees';render()};
 el('back').onclick=()=>move(frame.first-frame.count);
 el('next').onclick=()=>move(frame.first+frame.count);
 el('start').onchange=e=>move(+e.target.value);
 el('open').onclick=()=>{remember();reset();s.shape=Array(6).fill(s.capo);render(true)};
 el('undo').onclick=()=>{if(history.length){reset();s=history.pop();render()}};
 el('clear').onclick=()=>{remember();reset();s.shape=blank();render()};
 map.onkeydown=event=>{
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const old=event.target.closest('button');if(!old)return;
  event.preventDefault();
  let i=+old.dataset.i,f=+old.dataset.f;
  if(event.key==='ArrowUp')i=Math.min(i+1,5);
  if(event.key==='ArrowDown')i=Math.max(i-1,0);
  if(event.key==='Home')f=s.capo;
  if(event.key==='End')f=s.frets;
  if(['ArrowLeft','ArrowRight'].includes(event.key)){
   const forward=(event.key==='ArrowRight')!==s.left;
   if(f===s.capo&&forward)f=frame.first;
   else f=Math.min(s.frets,Math.max(s.capo,f+(forward?1:-1)));
  }
  if(!cell(i,f))move(f<frame.first?f:f-frame.count+1);
  map.querySelector('[tabindex="0"]').tabIndex=-1;
  const next=cell(i,f);next.tabIndex=0;next.focus({preventScroll:true});
 };
 map.onclick=event=>{
  const b=event.target.closest('button');if(!b)return;
  const i=+b.dataset.i,f=+b.dataset.f,repeated=selected?.i===i&&selected.f===f;
  reset();
  if(s.mode==='identify'){
   remember();s.shape[i]=s.shape[i]===f?null:f;render();
  }else{
   selected=repeated?null:{i,f};drawBoard();readout();
  }
  const focus=cell(i,f);map.querySelector('[tabindex="0"]').tabIndex=-1;
  focus.tabIndex=0;focus.focus({preventScroll:true});
 };
 results.onclick=event=>{
  const btn=event.target.closest('button');if(!btn)return;
  reset();const d=btn.dataset;
  if(btn.id==='fb-modify'){
   remember();s.mode='identify';s.shape=model.shape.slice();
  }else if(d.choice!==undefined)s.index=+d.choice;
  else{
   const c=d.triad!==undefined?model.triads[+d.triad]:model.solutions[+d.match];
   s.mode='chord';s.root=c.root;s.quality=c.quality;s.index=0;
   if(c.label?.includes('♭'))s.flats=true;
   if(c.label?.includes('♯'))s.flats=false;
  }
  render(true);showNeck();
 };
 el('target').onchange=preview;
 el('apply').onclick=()=>{
  const t=el('target').value,{moved}=retune({...s,shape:model.shape},t);
  if(!moved)return;
  remember();reset();s.tuning=t;s.shape=moved;s.mode='identify';
  render(true);showNeck();
 };
 el('hear').onclick=()=>hear(soundNotes().map(n=>hz(n,s.a4)),el('sound'));
 window.addEventListener('pagehide',silence);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()});
 el('share').onclick=async()=>{
  const id=++copyId,url=new URL(link({...s,start:frame.first}),location.origin).href;
  el('manual').hidden=true;
  try{await navigator.clipboard.writeText(url);if(id===copyId)tell('Fretboard link copied.')}
  catch{
   if(id!==copyId)return;
   const input=el('manual');input.hidden=false;input.value=url;input.focus();input.select();
   tell('Copy the selected link to share this map.');
  }
 };
 const paper=()=>renderPrint(el('sheet'),model);
 window.addEventListener('beforeprint',paper);
 el('print').onclick=()=>{silence();paper();window.print()};
 render(s.mode==='chord'&&!new URLSearchParams(location.search).has('start'));
 // Optional tools have separate failure paths. All original controls work
 // even if an extra module is unavailable or device storage is blocked.
 const current=()=>({...s,shape:s.shape.slice(),start:frame.first});
 function openMap(state,back=false){
  returnMap=back?null:current();el('return').hidden=back;
  remember();reset();s={...state,shape:state.shape.slice()};render();
  el('controls').scrollIntoView({block:'start',behavior:'instant'});
  el('tuning').focus({preventScroll:true});
 }
 el('return').onclick=()=>{if(returnMap)openMap(returnMap,true)};
 import('./workbench.mjs?v=86a&cx=88').then(({mountTools})=>mountTools({current,openMap,tell,onRender:fn=>refreshStudy=fn,frame:()=>({...frame})}))
 .catch(()=>tell('Extra tools unavailable. Reload to try again.'));
 const fit=()=>{if(previousWidth!==map.clientWidth)drawBoard()};
 if(window.ResizeObserver)new ResizeObserver(fit).observe(map);
 else window.addEventListener('resize',fit);
}
