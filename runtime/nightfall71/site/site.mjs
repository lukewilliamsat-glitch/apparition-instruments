import {createBasketCounter} from './basket-count.mjs?build=sentinel77a-c1';
import {deploymentPath,deploymentRoot} from './deployment.mjs?build=sentinel77a-c1';
import {bootOperations} from './operations/public.mjs?build=nightfall-0045';
// Keep existing root-relative routes inside a project subpath when the site is
// hosted below the domain root (for example on GitHub Pages).
function keepInDeploymentRoot(element){
 for(const attribute of ['href','src','action']){
  const value=element?.getAttribute?.(attribute);
  if(value?.startsWith('/'))element.setAttribute(attribute,deploymentPath(value));
 }
}
if(deploymentRoot.pathname!=='/'){
 document.querySelectorAll('[href^="/"],[src^="/"],[action^="/"]').forEach(keepInDeploymentRoot);
 document.addEventListener('click',event=>keepInDeploymentRoot(event.target.closest?.('a[href^="/"]')),true);
 document.addEventListener('submit',event=>keepInDeploymentRoot(event.target),true);
}
const menu=document.querySelector('.menu-button'),mobileNav=document.querySelector('#mobile-nav');
if(!document.location?.pathname.includes('/admin/')){const footer=document.querySelector('.footer-links');if(footer&&!footer.querySelector('a[href="/news/"]')){const link=document.createElement('a');link.href=deploymentPath('/news/');link.textContent='News';footer.append(link);}if(footer&&!footer.querySelector('a[href="/newsletter/"]')){const link=document.createElement('a');link.href=deploymentPath('/newsletter/');link.textContent='Newsletter';footer.append(link);}bootOperations(document);}
function closeMenu(){
 if(!menu||!mobileNav)return;
 menu.setAttribute('aria-expanded','false');
 mobileNav.hidden=true;
 menu.querySelector('span').textContent='+';
 for(const group of mobileNav.querySelectorAll('.nav-components'))group.open=false;
}
if(menu&&mobileNav){
 const desktopNav=document.querySelector('.site-header nav');
 menu.addEventListener('click',()=>{
  if(!mobileNav.hidden)return closeMenu();
  menu.setAttribute('aria-expanded','true');
  mobileNav.hidden=false;
  menu.querySelector('span').textContent='−';
 });
 for(const a of mobileNav.querySelectorAll('a'))a.addEventListener('click',e=>{
  const staying=a.target==='_blank'||e.ctrlKey||e.metaKey||e.shiftKey;
  const inside=mobileNav.contains(document.activeElement);
  closeMenu();
  if(staying&&inside)menu.focus({preventScroll:true});
 });
 const dismiss=e=>{
  if(!mobileNav.hidden&&!menu.contains(e.target)&&!mobileNav.contains(e.target))closeMenu();
 };
 document.addEventListener('click',dismiss);
 document.addEventListener('focusin',dismiss);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!mobileNav.hidden){closeMenu();menu.focus();}
 });
 window.matchMedia('(min-width: 1181px)').addEventListener('change',e=>{
  const active=document.activeElement;
  if(e.matches){
   const move=menu===active||mobileNav.contains(active);
   closeMenu();
   if(move)(desktopNav?.querySelector('summary')||document.querySelector('.site-header .brand-logo'))?.focus();
  }else if(desktopNav?.contains(active)){
   for(const group of desktopNav.querySelectorAll('.nav-components'))group.open=false;
   menu.focus();
  }
 });
}
document.querySelectorAll('[data-year]').forEach(el=>el.textContent=new Date().getFullYear());
const updateCount=createBasketCounter({onCount:count=>document.querySelectorAll('[data-basket-count]').forEach(el=>{el.textContent=String(count);})});
updateCount();window.addEventListener('storage',updateCount);window.addEventListener('apparition:basket-changed',updateCount);window.addEventListener('pageshow',updateCount);
const motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion=motionQuery.matches,queued=false;
if(document.body.classList.contains('home-page')){
 const heroArt=document.querySelector('.hero-art');
 const heroContent=document.querySelector('.hero-content');
 if(heroArt)heroArt.dataset.speed='0.14';
 if(heroContent){heroContent.classList.add('parallax');heroContent.dataset.speed='0.025';}
 document.querySelectorAll('.collection>.section-top,.home-generator,.ethos>.section-top,.hub-preview>.section-top,.guitar-teaser').forEach(el=>el.classList.add('reveal'));
}
if(!reduceMotion&&'IntersectionObserver' in window){
 document.body.classList.add('motion-ready');
 const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target);}});},{threshold:.05});
 document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));
}
const layers=[...document.querySelectorAll('.parallax')],progress=document.querySelector('.progress');
function updateScroll(){
 const viewport=window.innerHeight;
 if(progress){const max=document.documentElement.scrollHeight-viewport;progress.style.transform=`scaleX(${max>0?Math.max(0,Math.min(1,window.scrollY/max)):0})`;}
 layers.forEach(layer=>{if(reduceMotion){layer.style.transform='none';return;}const box=layer.parentElement.getBoundingClientRect();if(box.bottom>0&&box.top<viewport){const speed=Number(layer.dataset.speed)||0;const shift=layer.classList.contains('art-parallax')?Math.max(-35,Math.min(35,(viewport/2-box.top-box.height/2)*speed)):-box.top*speed;layer.style.transform=`translate3d(0,${shift}px,0)`;}});
 queued=false;
}
if(layers.length||progress){window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(updateScroll);}},{passive:true});window.addEventListener('resize',updateScroll);}
motionQuery.addEventListener('change',e=>{reduceMotion=e.matches;if(reduceMotion)document.body.classList.remove('motion-ready');updateScroll();});if(layers.length||progress)updateScroll();

const dropdowns=[...document.querySelectorAll('.nav-components')];
for(const item of dropdowns){item.addEventListener('toggle',()=>{if(item.open)dropdowns.filter(x=>x!==item).forEach(x=>x.open=false);});item.addEventListener('keydown',e=>{const links=[...item.querySelectorAll('a')];if(e.key==='Escape'){item.open=false;item.querySelector('summary').focus();e.stopPropagation();}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();item.open=true;const index=links.indexOf(document.activeElement),next=e.key==='ArrowDown'?(index+1)%links.length:(index<=0?links.length-1:index-1);links[next].focus();}});}
document.addEventListener('click',e=>dropdowns.forEach(d=>{if(!d.contains(e.target))d.open=false;}));
// Hover is an enhancement to native disclosure, not a dependency for touch or keyboard use.
const hoverNavigation=matchMedia('(hover: hover) and (min-width: 1181px)');
for(const item of dropdowns){item.addEventListener('pointerenter',()=>{if(hoverNavigation.matches)item.open=true;});item.addEventListener('pointerleave',()=>{if(hoverNavigation.matches&&!item.contains(document.activeElement))item.open=false;});item.addEventListener('focusout',()=>queueMicrotask(()=>{if(!item.contains(document.activeElement)&&!item.matches(':hover'))item.open=false;}));}

// Preserve open design work. Let native anchors handle new tabs, modifier keys,
// keyboard and context menus. In-app views, fragments and downloads stay local.
if (['circuit-forge','wiring-generator'].includes(document.body.dataset.cv)) {
 const here=location.pathname.replace(/index\.html$/,'');
 const prepare=a=>{
  if (!(a instanceof HTMLAnchorElement)||!a.hasAttribute('href')||a.hasAttribute('download')) return;
  const url=a;
  if (!['http:','https:'].includes(url.protocol)) return;
  if (url.origin===location.origin && url.pathname.replace(/index\.html$/,'')===here) return;
  if(a.target!=='_blank')a.target='_blank';
  if(!a.relList.contains('noopener')||!a.relList.contains('noreferrer'))a.relList.add('noopener','noreferrer');
  if(!a.hasAttribute('aria-description'))a.setAttribute('aria-description','Opens in a new tab');
  if (!a.hasAttribute('title')) a.title='Opens in a new tab';
 };
 const scan=n=>{
  if(n.nodeType!==1)return;
  if(n.matches('a[href]'))prepare(n);
  n.querySelectorAll('a[href]').forEach(prepare);
 };
 scan(document.body);
 new MutationObserver(batch=>{
  for(const change of batch) {
   if(change.type==='attributes') {if(change.target.matches('a'))prepare(change.target);}
   else change.addedNodes.forEach(scan);
  }
 }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href']});
 document.addEventListener('click',e=>prepare(e.target.closest?.('a[href]')),true);
}
