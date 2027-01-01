import {families,publicItem,selectionURL,restore,differences} from './compare-model.mjs?v=252';
function node(tag,cls='',text=''){
 const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;
}
function button(text,run,cls=''){
 const b=node('button',cls,text);b.type='button';b.addEventListener('click',run);return b;
}
function link(path,text,cls=''){
 const a=node('a',cls,text);a.href=path;a.target='_blank';a.rel='noopener';return a;
}
function local(path,section){
 if(!path)return null;
 try{
  const u=new URL(path,location.origin);
  if(u.origin===location.origin&&u.pathname.startsWith(section))return u.pathname+u.search+u.hash;
 }catch{}
 return null;
}
export function mountComparison({rows,tools},electricalValue,modelURL){
 if(typeof HTMLDialogElement!=='function'||!HTMLDialogElement.prototype.showModal||document.getElementById('compare-parts'))return;
 const items=new Map(),panels=new Map(),buttons=new Map(),byFamily=new Map(),counts=new Map();
 for(const {p,card} of rows){
  const item=publicItem(p),buy=card?.querySelector('.component-purchase');
  if(!item||!buy||items.has(item.id))continue;
  item.href=local(card.querySelector('a.component-detail-link')?.getAttribute('href'),'/products/');
  if(!item.href)continue;
  // Read the existing public text, never wholesale prices, costs or counts.
  item.price=buy.querySelector('strong')?.textContent.trim()||'';
  item.availability=card.querySelector('.component-stock')?.textContent.trim()||'';
  try{item.model=local(modelURL(electricalValue(p)),'/circuit-forge/')}catch{item.model=null}
  items.set(item.id,item);counts.set(item.category,(counts.get(item.category)||0)+1);
  if(!byFamily.has(item.category))byFamily.set(item.category,new Set());
  panels.set(item.id,buy);
 }
 if(items.size<2)return;
 const css=node('link');css.rel='stylesheet';css.href=new URL('./compare.css?v=252',import.meta.url);document.head.append(css);
 const tray=node('div','cp-tray'),status=node('div','cp-status'),dialog=node('dialog','cp-dialog');
 status.setAttribute('role','status');dialog.id='compare-parts';dialog.setAttribute('aria-labelledby','cp-heading');
 const hook=tools.nextElementSibling?.classList.contains('value-guide')?tools.nextElementSibling:tools;
 hook.after(tray,status);document.body.append(dialog);
 let focus,category,onlyChanges=false,revision=0,openFromLink=false;
 function removeParam(){
  if(!openFromLink)return;
  openFromLink=false;
  try{const u=new URL(location.href);u.searchParams.delete('compare');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}catch{}
 }
 function clear(key){
  byFamily.get(key).clear();status.textContent='';update();
 }
 function open(key,trigger){
  if(dialog.open||byFamily.get(key)?.size<2)return;
  category=key;focus=trigger;onlyChanges=false;draw();dialog.showModal();
  dialog.querySelector('.cp-close').focus({preventScroll:true});
 }
 function toggle(item){
  const set=byFamily.get(item.category);
  const message=buttons.get(item.id).msg;
  if(set.has(item.id))set.delete(item.id);
  else if(set.size<4)set.add(item.id);
  else{message.textContent='Four selected. Remove one to add this part.';return}
  status.textContent='';update();
 }
 function update(){
  tray.replaceChildren();
  for(const [key,set] of byFamily){
   if(!set.size)continue;
   const strip=node('div','cp-group');
   strip.append(node('span','',families[key].label+' · '+set.size+' of 4'));
   if(set.size>=2){
    const review=button('Compare '+set.size,()=>open(key,review),'cp-review');
    review.setAttribute('aria-label','Compare '+set.size+' '+families[key].label.toLowerCase());
    strip.append(review);
   }else strip.append(node('span','cp-next','Choose another from this family.'));
   const clearBtn=button('Clear',()=>{clear(key);const t=tools.querySelector('input');t?.focus({preventScroll:true})});
   clearBtn.setAttribute('aria-label','Clear selected '+families[key].label.toLowerCase());
   strip.append(clearBtn);tray.append(strip);
  }
  tray.hidden=!tray.childElementCount;
  for(const [id,{choice,show,msg}] of buttons){
   const set=byFamily.get(items.get(id).category),selected=set.has(id);
   choice.textContent=selected?'✓ Selected':'Compare';
   choice.setAttribute('aria-pressed',String(selected));
   choice.setAttribute('aria-label',(selected?'Selected for comparison · ':'Compare ')+items.get(id).name);
   show.setAttribute('aria-label','Compare '+set.size+' '+families[items.get(id).category].label.toLowerCase());
   show.hidden=!selected||set.size<2;
   show.textContent='Compare '+set.size+' →';msg.textContent='';
  }
 }
 for(const item of items.values()){
  if(counts.get(item.category)<2)continue;
  const block=node('div','cp-row');
  const choice=button('',()=>toggle(item),'cp-choice');
  const show=button('',()=>open(item.category,show),'cp-open');
  const msg=node('span','cp-limit');msg.setAttribute('role','status');
  buttons.set(item.id,{choice,show,msg});block.append(choice,show,msg);
  panels.get(item.id).after(block);
 }
 function draw(){
  const token=++revision,set=byFamily.get(category),list=[...set].map(id=>items.get(id)),family=families[category];
  dialog.replaceChildren();
  const top=node('div','cp-head'),title=node('h2','','Compare '+family.label.toLowerCase());title.id='cp-heading';
  const close=button('Close',()=>dialog.close(),'cp-close');
  top.append(title,close);
  const body=node('div','cp-body'),note=node('p','cp-note',family.note);
  const toolbar=node('div','cp-toolbar'),switcher=node('label'),check=node('input');check.type='checkbox';check.checked=onlyChanges;
  switcher.append(check,' Differences only');
  const copied=node('span','cp-copied');copied.setAttribute('role','status');
  const path=selectionURL(list),address=path&&location.origin+path;
  const manual=node('input','cp-url');manual.readOnly=true;manual.hidden=true;manual.setAttribute('aria-label','Comparison link');
  const share=button('Copy comparison link',async()=>{
   if(!address)return;
   try{
    await navigator.clipboard.writeText(address);
    if(dialog.open&&revision===token)copied.textContent='Link copied';
   }catch{
    if(!dialog.open||revision!==token)return;
    manual.hidden=false;manual.value=address;manual.select();copied.textContent='Copy the selected link';
   }
  });
  toolbar.append(switcher,share,copied,manual);
  const frame=node('div','cp-frame');frame.tabIndex=0;frame.setAttribute('role','region');frame.setAttribute('aria-label','Comparison table. Scroll across to see every part.');
  const table=node('table');table.style.setProperty('--parts',String(list.length));
  const headings=table.createTHead().insertRow(),head=node('th','','Part');
  head.scope='col';headings.append(head);
  for(const item of list){
   const th=node('th');th.scope='col';
   const remove=button('Remove',()=>{
    set.delete(item.id);removeParam();update();
    if(set.size<2){
     // The opener is hidden when only one part remains. Return to its toggle
     // or to the remaining selection in the same family.
     const toggles=[buttons.get(item.id),...[...set].map(id=>buttons.get(id))];
     focus=toggles.find(x=>x.choice.isConnected&&x.choice.getClientRects().length)?.choice;
     dialog.close();return;
    }
    draw();dialog.querySelector('.cp-close').focus();
   });
   remove.setAttribute('aria-label','Remove '+item.name);
   th.append(link(item.href,item.name),remove);headings.append(th);
  }
  const tbody=table.createTBody();
  const fields=differences(list);
  for(const row of fields){
   const tr=tbody.insertRow(),label=node('th','',row.label);label.scope='row';tr.append(label);
   if(!row.different&&!row.always)tr.className='cp-same';
   for(const value of row.values)tr.insertCell().textContent=value||'Not listed';
  }
  if(list.some(i=>i.model)){
   const row=tbody.insertRow(),label=node('th','','Signal Forge');label.scope='row';row.append(label);
   for(const i of list){
    const td=row.insertCell();
    if(i.model)td.append(link(i.model,'Model value ↗'));else td.textContent='No matching preset';
   }
  }
  const filter=()=>{onlyChanges=check.checked;for(const row of table.querySelectorAll('.cp-same'))row.hidden=onlyChanges};
  check.addEventListener('change',filter);filter();
  frame.append(table);
  const links=node('div','cp-links');links.append(link(family.guide,family.guideName+' ↗'));
  if(category!=='treble-bleeds')links.append(link('/luthier-hub/matching-guitar-pots-and-capacitors/#batch-match','Match measured parts ↗'));
  body.append(note,toolbar,frame,node('p','cp-fine','Product links open in a new tab. Signal Forge models supported electrical values. Check physical dimensions and the current price on each product page.'),links);
  dialog.append(top,body);
 }
 dialog.addEventListener('close',()=>{
  // Native close events are queued. A newer comparison may already be open.
  if(dialog.open){removeParam();return}
  ++revision;removeParam();dialog.replaceChildren();
  const fallback=[...buttons.values()].find(x=>x.choice.isConnected&&x.choice.getClientRects().length)?.choice;
  const target=focus?.isConnected&&focus.getClientRects().length?focus:tray.querySelector('button')||fallback;
  if(target)target.focus();
 });
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 update();
 const incoming=restore(location.search,items);
 if(incoming){
  openFromLink=true;
  if(!incoming.length){status.textContent='This selection is incomplete or no longer available. Choose parts from the current list.';removeParam();return}
  const key=incoming[0].category;
  for(const i of incoming)byFamily.get(key).add(i.id);
  update();open(key,tray.querySelector('.cp-review'));
 }
}
