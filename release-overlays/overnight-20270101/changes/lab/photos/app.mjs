import {$,esc,btn,input,select,num,actions,fmt,today,uid,tell,fail} from '../ui.mjs';
import {photo,sheet,local} from './store.mjs';

function start(){
 const root=$('#lab'),labels=['Before','After'];
 let images=[null,null],url=['',''],generation=[0,0],marks=[],day=today(),dirty=false,busy=false,slide=false;
 const field=k=>$('[name="'+k+'"]');
 const changed=()=>{dirty=true};
 const pair=()=>({id:uid(),title:field('title').value.trim(),images:images.slice(),marks:structuredClone(marks),day});
 const locked=async action=>{
  if(busy)throw Error('Please wait for the current operation.');
  busy=true;root.inert=true;
  try{return await action()}finally{busy=false;root.inert=false}
 };
 const confirmReset=()=>!dirty||confirm('Discard this unsaved comparison?');
 const revoke=i=>{if(url[i])URL.revokeObjectURL(url[i]);url[i]=''};
 const set=(i,v)=>{revoke(i);images[i]=v;url[i]=v?URL.createObjectURL(v):''};
 root.innerHTML=`<div class="stack">
 <section class="box camera"><div class="line"><span class="stamp">Photo bench · local only</span><div class="actions">
 <button data-do="layout" data-key="pair" aria-pressed="true">Side by side</button><button data-do="layout" data-key="slide" aria-pressed="false" disabled>Wipe comparison</button></div></div>
 <p>Use the same angle and framing for both shots. Choose JPEG, PNG or WebP up to 18 MB. Pictures stay in memory until you save a copy or leave.</p>
 <div class="pair pickers">${labels.map((label,i)=>`<label>${label}<input type="file" data-pick="${i}" accept="image/png,image/jpeg,image/webp"></label>`).join('')}</div>
 <div id="stage" class="rule"></div>
 <div id="split" hidden><label>Before visible <output id="percent">50%</output><input type="range" min="0" max="100" value="50" step="1" name="division"></label>
 <p><small>Both photos are fitted inside the same frame. Use side by side to mark individual details.</small></p></div>
 <div class="actions rule">${btn('exchange','Swap sides')+btn('reset','Clear bench')}</div>
 </section>
 <div class="file"><section class="box"><span class="stamp">Detail markers</span>
 <h2>What changed?</h2><p>Tap either photo to set the position of a numbered pin, or specify its coordinates below. Add up to eight details.</p>
 <form data-do="pin"><div class="fields">${select('side','Photo',{0:'Before',1:'After'},0)+num('x','Across · %',50,0,100,1)+num('y','Down · %',50,0,100,1)}</div>
 ${input('note','Detail','','maxlength="84" required placeholder="e.g. Re-routed switch lead"')}
 <div class="actions rule"><button>Add pin</button></div></form><div id="markers"></div></section>
 <div class="stack"><section class="box"><span class="stamp">Workshop record</span>
 ${input('title','Title','','maxlength="68" required placeholder="e.g. Control cavity rewire"')}
 <p>Save a separate copy on this device or export a side-by-side JPEG with the title, date and numbered notes.</p>
 <div class="actions">${btn('save','Save pair')+btn('export','Export JPEG','','primary')}</div>
 <p><small>Saved pairs are resized to 1,440 pixels on the longest side at most. Original files stay unchanged. Review photos and captions for personal details before sharing.</small></p></section>
 <section class="box"><h2>Saved pairs</h2><p>Visible to anyone using this browser profile, including after sign-out. Excluded from service book backups and JSON exports.</p><div id="stored"></div></section></div></div></div>`;
 function show(){
  const stage=$('#stage'),ready=images.every(Boolean);
  if(!ready)slide=false;
  $('[data-key=slide]').disabled=!ready;
  for(const key of ['slide','pair'])$('[data-key='+key+']').setAttribute('aria-pressed',String((key==='slide')===slide));
  $('[data-do=exchange]').disabled=!ready;
  $('#split').hidden=!slide;
  if(slide){
   stage.innerHTML=`<div class="wipe" style="--cut:${+field('division').value}%"><img alt="After" src="${url[1]}"><img alt="Before" src="${url[0]}"><div class="edge"></div><span>Before</span><span>After</span></div>`
  }else{
   stage.innerHTML=`<div class="pair frames">${labels.map((name,i)=>`<figure><figcaption>${name}</figcaption>
   ${url[i]?`<div class="picture" data-photo="${i}"><img src="${url[i]}" alt="${name} guitar photograph">
   ${marks.map((m,n)=>m.side===i?`<span class="dot" aria-hidden="true" style="left:${m.x}%;top:${m.y}%">${n+1}</span>`:'').join('')}</div>`:`<div class="empty"><span class="stamp">0${i+1} · ${name}</span><p>Choose a photo above</p></div>`}</figure>`).join('')}</div>`
  }
  $('#markers').innerHTML=marks.map((m,i)=>`<div class="row line"><div><small>${i+1} · ${labels[m.side]} · ${m.x}%, ${m.y}%</small><p>${esc(m.note)}</p></div>${btn('remove','Remove pin '+(i+1),i)}</div>`).join('')
 }
 async function list(){
  const holder=$('#stored');
  try{
   const rows=await local('list');
   holder.innerHTML=`<small>${rows.length} / 12 pairs</small>`+rows.map(r=>`<div class="row"><strong>${esc(r.title)}</strong><p>${fmt(r.day)}</p><div class="actions">${btn('load','Open',r.id)+btn('delete','Delete',r.id)}</div></div>`).join('')
  }catch{holder.textContent='Device storage unavailable. Compare and export without saving.'}
 }
 function clear(){
  day=today();dirty=false;marks=[];slide=false;
  for(const i of [0,1]){generation[i]++;set(i,null);$('[data-pick="'+i+'"]').value=''}
  field('title').value='';$('[data-do=pin]').reset();show()
 }
 function final(){
  if(!images.every(Boolean)||!field('title').value.trim())throw Error('Choose both pictures and give the pair a title.');
  if(field('note').value.trim())throw Error('Add the current pin or clear its description first.');
  return pair()
 }
 root.addEventListener('change',async e=>{
  const el=e.target;if(!el.hasAttribute('data-pick'))return;
  const file=el.files[0],i=+el.dataset.pick;
  el.value='';
  if(!file)return;
  if(images[i]&&!confirm('Replace this picture and remove its pins?'))return;
  try{
   await locked(async()=>{
    const ticket=++generation[i],blob=await photo(file);
    if(generation[i]!==ticket)return;
    set(i,blob);marks=marks.filter(m=>m.side!==i);
    day=today();changed();show();tell(labels[i]+' photo prepared locally.')
   })
  }catch(e){tell(e.message)}
 });
 root.addEventListener('click',e=>{
  const area=e.target.closest('[data-photo]');if(!area)return;
  const rect=area.getBoundingClientRect();
  field('side').value=area.dataset.photo;
  field('x').value=Math.max(0,Math.min(100,Math.round(100*(e.clientX-rect.left)/rect.width)));
  field('y').value=Math.max(0,Math.min(100,Math.round(100*(e.clientY-rect.top)/rect.height)));
  field('note').focus();tell('Pin position set. Add a description to keep it.')
 });
 root.addEventListener('input',e=>{
  if(e.target.name==='division'){
   const value=+e.target.value+'%';$('.wipe')?.style.setProperty('--cut',value);$('#percent').textContent=value
  }else if(['title','note'].includes(e.target.name))changed()
 });
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 window.addEventListener('pagehide',()=>{clear()});
 window.addEventListener('pageshow',e=>{if(e.persisted)list()});
 actions(root,{
  layout(k){slide=k==='slide';show()},
  exchange(){images.reverse();url.reverse();marks=marks.map(m=>({...m,side:1-m.side}));field('side').value=String(1-Number(field('side').value));changed();show()},
  reset(){if(confirmReset())clear()},
  pin(d){
   if(!images[+d.side])throw Error('Choose that photo first.');
   if(marks.length>=8||!d.note.trim())throw Error('Give each pin a description. Up to eight pins per comparison.');
   marks.push({side:+d.side,x:+d.x,y:+d.y,note:d.note.trim()});field('note').value='';changed();slide=false;show();tell('Pin '+marks.length+' added.')
  },
  remove(k){marks.splice(+k,1);changed();show()},
  save(){return locked(async()=>{
   const value=final();await local('add',value);dirty=false;await list();tell('A separate pair was saved on this device.')
  })},
  export(){return locked(async()=>{
   const blob=await sheet(final()),a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download='Apparition-before-after.jpg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
  })},
  load(id){return locked(async()=>{
   if(!confirmReset())return;
   const row=await local('get',id);
   if(!row){await list();throw Error('Pair unavailable. Check whether another tab removed it.')}
   clear();row.images.forEach((v,i)=>set(i,v));marks=row.marks;day=row.day;field('title').value=row.title;
   show();$('#stage').scrollIntoView({block:'center'});tell('Pair opened. Saving makes a new copy.')
  })},
  delete(id){return locked(async()=>{
   if(confirm('Remove this saved pair from the browser? Any open copy remains on the bench until cleared.')){
    await local('remove',id);await list();tell('Saved pair removed.')
   }
  })}
 });
 show();list()
}
try{start()}catch(e){fail(e)}
