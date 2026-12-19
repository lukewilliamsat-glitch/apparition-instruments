// Keep the workbenches' own inputs, circuit snapshots and export/purchase permissions.
const by=id=>document.getElementById(id);
const make=(tag,cls,text)=>{
 const node=document.createElement(tag);node.className=cls;
 if(text)node.textContent=text;
 return node;
};
function link(copy,href){
 const a=make('a','',copy);a.href=href;return a;
}
function bar(intro){
 const nav=make('nav','cv-tools');
 nav.setAttribute('aria-label','Workshop shortcuts');
 const home=intro.querySelector('a[href="/interactive-tools/"]'),line=home.parentElement;
 nav.append(home);if(!line.textContent.trim())line.remove();
 intro.after(nav);
 return nav;
}
function jump(nav,name,target){
 const btn=make('button','',name);
 btn.type='button';nav.append(btn);
 btn.addEventListener('click',()=>{
  if(target.matches('details'))target.open=true;
  const focus=target.matches('details')?target.querySelector('summary'):target;
  if(!focus.hasAttribute('tabindex')&&!focus.matches('summary'))focus.tabIndex=-1;
  focus.focus({preventScroll:true});target.scrollIntoView({block:'start'});
 });
 return btn;
}
// Only link to the snapshot supplied by the active tool. Withdraw stale links on edits.
function mirror(owner,nav,title){
 if(!owner)return;
 const copy=make('a','cv-revisit',title);
 function sync(){
  copy.hidden=owner.hidden||!owner.hasAttribute('href')||owner.getAttribute('aria-disabled')==='true';
  if(copy.hidden)copy.removeAttribute('href');else copy.href=owner.href;
 }
 new MutationObserver(sync).observe(owner,{attributes:true,attributeFilter:['hidden','href','aria-disabled']});
 sync();nav.append(copy);
}
function catalogue(){
 const box=make('div','cv-catalogue');
 const list=make('nav','cv-families');list.setAttribute('aria-label','Shop component families');
 box.append(make('h3','','Browse components'),make('p','','Check the values, dimensions and fit for your guitar.'),list);
 for(const [slug,copy,art] of [['potentiometers','Pots','pot'],['capacitors','Capacitors','cap'],['treble-bleeds','Treble bleeds','bleed']]){
  const item=link(copy,'/components/'+slug+'/');
  const image=make('img','');image.alt='';image.loading='lazy';image.width=80;image.height=50;
  image.src='/visual/mastercraft/'+art+'.webp';item.prepend(image);list.append(item);
 }
 return box;
}
function wire(){
 const viewport=by('generator-viewport'),guide=document.querySelector('.guided-workshop');
 const nav=bar(document.querySelector('.generator-heading'));
 jump(nav,'Configure',by('generator-options')).classList.add('cv-config');
 jump(nav,'Diagram',viewport);
 const walk=jump(nav,'Guided build',guide);
 mirror(by('generator-source-circuit'),nav,'Original circuit ↗');
 mirror(by('build-kit'),nav,'Build kit →');
 const place=()=>{
  walk.hidden=guide.hidden;
  if(!guide.hasAttribute('data-guided-entry')&&guide.previousElementSibling?.matches('.bench-control-region'))viewport.after(guide);
 };
 // The original workbench mounts the guide after initialising its controls.
 const watcher=new MutationObserver(place);
 watcher.observe(guide,{attributes:true,attributeFilter:['hidden','data-guided-entry']});
 watcher.observe(by('workbench'),{childList:true});
 place();
 document.querySelector('.bench-inventory')?.append(catalogue());
}
function bleed(){
 const form=by('designer-inputs'),nav=bar(document.querySelector('.designer-intro'));
 const network=form.elements.namedItem('type').closest('fieldset');
 const other=[...form.querySelectorAll('fieldset')].filter(group=>group!==network);
 const advanced=make('details','cv-measurements');
 advanced.open=matchMedia('(min-width:901px)').matches;
 advanced.append(make('summary','','Pickup, controls & cable'),...other);
 form.querySelector('h2').after(network,advanced);
 [network,...other].forEach((group,index)=>{
  const n=group.querySelector('legend small');
  if(n)n.textContent=n.textContent.replace(/^\d+/,'0'+(index+1));
 });
 advanced.addEventListener('invalid',()=>advanced.open=true,true);
 jump(nav,'Network',form);
 jump(nav,'Response',document.querySelector('.response-panel'));
 mirror(by('designer-source-circuit'),nav,'Original circuit ↗');
 const products=by('matching-products');
 const exact=jump(nav,'View matches ↓',products);
 const shop=link('Treble bleeds →','/components/treble-bleeds/');
 const update=()=>{
  exact.hidden=products.hidden||!products.querySelector('a[href]');
  shop.hidden=!exact.hidden;
 };
 nav.append(shop);update();
 new MutationObserver(update).observe(products,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true});
}
function forge(){
 const mount=()=>{
  const shell=document.querySelector('.forge-app-shell');
  const actions=shell?.querySelector('.forge-build-actions'),parts=by('forge-logical-parts');
  if(!actions||!parts?.querySelector('details'))return false;
  const toggle=make('button','cv-continue','Tools, build & export');toggle.type='button';
  const group=make('div','cv-handover');
  group.id='cv-handover';
  group.append(...actions.childNodes);actions.append(toggle,group);
  toggle.setAttribute('aria-controls',group.id);
  const set=open=>toggle.setAttribute('aria-expanded',String(open));
  set(false);
  toggle.onclick=()=>set(toggle.getAttribute('aria-expanded')!=='true');
  actions.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&toggle.offsetWidth){set(false);toggle.focus()}
  });
  const details=parts.querySelector('details');
  details.open=true;
  parts.prepend(catalogue());
  return true;
 };
 if(mount())return;
 const watcher=new MutationObserver(()=>{if(mount())watcher.disconnect()});
 watcher.observe(by('main'),{childList:true,subtree:true});
}
const page=document.body.dataset.unity;
if(page==='forge')forge();
if(page==='wire')wire();
if(page==='bleed')bleed();
