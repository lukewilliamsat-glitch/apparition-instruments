// Presentation only. The existing shop owns the catalogue, controls, price and stock.
const main=document.querySelector('main');
const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n};
const base='/visual/mastercraft/';
const samples=new Map([
 ['capacitors',['cap','CDE 715P','0.022 µF · Orange Drop']],
 ['potentiometers',['pot','CTS 450G','Split-shaft potentiometer']],
 ['treble-bleeds',['bleed','Premium treble bleed','1 nF · 150 kΩ in parallel']]
]);
function target(link,node,id){
 node.id=id;link.href='#'+id;node.tabIndex=-1;
}
function photo(id){
 const image=el('img','u-sample');
 image.alt='';image.width=900;image.height=600;image.src=base+id+'.webp';
 return image;
}
function catalogue(){
 const plate=main.querySelector('.plate'),intro=main.querySelector('.intro');
 if(!plate)return;
 const tabs=main.querySelector('.tabs'),buttons=[...tabs.querySelectorAll('[data-cat]')];
 const specific=location.pathname.split('/').filter(Boolean).at(-1);
 const heading=intro.querySelector('h1');
 intro.querySelector('.rule').textContent='The Workshop Collection';
 intro.querySelector('em')?.remove();
 intro.querySelector('p').textContent=({
  capacitors:'Compare capacitance, voltage ratings and dimensions for your tone circuit.',
  potentiometers:'Choose the resistance and taper for your controls, then check the shaft and mounting dimensions.',
  'treble-bleeds':'Compare capacitor values and circuit types to keep more treble as you turn down.'
 })[specific]||'Choose a component family or search by value, part number or manufacturer.';
 const browse=el('a','u-browse','Browse parts ↓');
 target(browse,main.querySelector('.shop'),'parts');
 // A fragment change makes the existing category router reset active filters.
 browse.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  const parts=main.querySelector('.shop');
  parts.scrollIntoView({block:'start'});parts.focus({preventScroll:true});
 });
 heading.parentElement.append(browse);
 for(const b of buttons){
  const sample=samples.get(b.dataset.cat);
  if(sample)b.querySelector('.drawing')?.replaceWith(photo(sample[0]));
 }
 const display=el('div','u-specimen'),label=el('div','u-label');
 const inspect=el('button','u-inspect','Inspect part');
 inspect.type='button';inspect.setAttribute('aria-haspopup','dialog');
 const dialog=el('dialog','u-study');
 dialog.setAttribute('aria-labelledby','u-study-title');
 const title=el('h2','');title.id='u-study-title';
 const close=el('button','u-close','Close ×');close.type='button';
 const stage=el('div','u-stage'),note=el('p','u-note');
 const turn=el('input','u-tilt');turn.type='range';turn.min=-100;turn.max=100;turn.value=0;
 turn.setAttribute('aria-label','Tilt the component');turn.hidden=true;
 const caption=el('p','u-caption');
 dialog.append(close,title,caption,stage,turn,note);
 main.append(dialog);
 let current;
 function update(){
  const active=buttons.find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.cat;
  const key=active||specific;
  const sample=samples.get(key)||samples.get('capacitors');
  if(current===sample)return;
  current=sample;
  const [id,name,spec]=sample;
  display.replaceChildren(photo(id));
  label.replaceChildren(el('small','','Workshop example'),el('strong','',name),el('span','',spec),inspect);
  inspect.setAttribute('aria-label','Inspect part · '+name);
 }
 plate.replaceChildren(display,label);plate.classList.add('u-plate');update();
 new MutationObserver(update).observe(tabs,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
 const shelf=main.querySelector('.shelf');
 const search=main.querySelector('.tools input');
 search.placeholder='Search parts or values';
 const list=main.querySelectorAll('.tools button[aria-pressed]');
 for(const [index,button] of list.entries()){
  button.title=button.getAttribute('aria-label');
  button.replaceChildren(el('span',index?'u-list':'u-grid'));
 }
 const filters=main.querySelector('dialog.wc-drawer');
 filters.setAttribute('aria-label','Filter components');
 const status=main.querySelector('#component-status');
 status.setAttribute('aria-live','polite');
 const reset=main.querySelector('.facets button');
 const clear=el('button','u-clear','Clear all');
 clear.type='button';clear.addEventListener('click',()=>{reset.click();search.focus({preventScroll:true})});
 const chips=el('div','u-chips');
 shelf.before(chips);
 function showFilters(){
  const entries=[...main.querySelectorAll('.facets input:checked')];
  chips.replaceChildren();
  for(const input of entries){
   const name=input.parentElement.childNodes[1]?.textContent.trim();
   const chip=el('button','u-filter',name+' ×');chip.type='button';
   chip.setAttribute('aria-label','Remove '+name+' filter');
   chip.onclick=()=>{input.click();queueMicrotask(()=>{(chips.querySelector('button')||search).focus({preventScroll:true})})};
   chips.append(chip);
  }
  if(entries.length||search.value)chips.append(clear);
  chips.hidden=!chips.childElementCount;
 }
 new MutationObserver(showFilters).observe(status,{childList:true});showFilters();
 if(typeof dialog.showModal!=='function'){inspect.hidden=true;return}
 let generation=0,rig;
 const dispose=()=>{generation++;rig?.dispose();rig=null;stage.replaceChildren();turn.hidden=true};
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',dispose);
 inspect.addEventListener('click',async()=>{
  dispose();
  const token=generation;
  const [id,name,spec]=current;
  title.textContent=name;caption.textContent=spec+' · Reference model';
  const img=photo(id);stage.append(img);
  note.textContent='Check the individual product listing for dimensions and specifications.';
  dialog.showModal();
  if(navigator.connection?.saveData||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const canvas=document.createElement('canvas');
  const fallback=()=>{if(generation===token){dispose();stage.append(img)}};
  try{
   const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
   if(!gl||!gl.getExtension('EXT_color_buffer_float'))return;
   const {mount}=await import('/visual/mastercraft/sv-017-1435cdc03c48e65d/showroom.mjs');
   if(generation!==token||!dialog.open)return;
   const view=rig=mount(canvas,gl);
   await view.prepare(id);
   if(generation!==token||!dialog.open)return;
   view.size(720,480,1.5);
   const render=()=>view.render(id,{t:1.3,x:Number(turn.value)/42,y:Number(turn.value)/130});
   turn.value=0;render();
   canvas.setAttribute('aria-hidden','true');
   canvas.addEventListener('webglcontextlost',fallback,{once:true});
   stage.replaceChildren(canvas);turn.hidden=false;
   turn.oninput=()=>{try{render()}catch{fallback()}};
   note.textContent='Move the slider to tilt the part. Check the listing for exact dimensions.';
  }catch{fallback()}
 });
 dialog.addEventListener('close',()=>{turn.oninput=null});
}
function product(){
 const info=main.querySelector('.product-info');
 if(!info)return;
 const links=el('nav','u-jumps');links.setAttribute('aria-label','Product sections');
 const comparison=main.querySelector('.product-comparison');
 for(const [item,id,name] of [[main.querySelector('.product-specifications'),'specifications','Specifications'],[comparison,'compare','Compare parts'],[main.querySelector('.product-fitment'),'fitment','Fitment']]){
  if(!item)continue;
  const a=el('a','',name+' ↓');target(a,item,id);links.append(a);
 }
 if(links.childElementCount)info.append(links);
 if(!comparison)return;
 const select=comparison.querySelector('select'),result=comparison.querySelector('.product-comparison-result');
 if(!select||!result)return;
 const note=el('p','u-difference');note.setAttribute('role','status');result.before(note);
 select.addEventListener('change',()=>{
  const rows=[...result.querySelectorAll('tbody tr')];
  let diff=0;
  for(const row of rows){
   const cells=row.querySelectorAll('td');
   if(cells.length===2&&cells[0].textContent!==cells[1].textContent){
    row.classList.add('u-different');diff++;
   }
  }
  note.textContent=rows.length?(diff?diff+' differing '+(diff===1?'row':'rows')+' highlighted.':'The listed values match.'):'';
 });
}
// The storefront mounts after its own catalogue request. Enhance it once without another read.
if(main){
 const init=()=>document.body.dataset.unity==='product'?product():catalogue();
 if(main.classList.contains('wc'))init();
 else{
  const ready=new MutationObserver(()=>{
   if(main.classList.contains('wc')){ready.disconnect();init()}
  });
  ready.observe(main,{attributes:true,attributeFilter:['class']});
 }
}
