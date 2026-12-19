// Keep the form, diagram, pricing, availability and basket under the existing kit controller.
const main=document.querySelector('.kit-main');
const find=selector=>main.querySelector(selector);
const bar=find('.builder-total-bar'),aside=find('.kit-aside'),nav=find('.u-locations');
const preview=find('#live-preview'),review=find('#kit-review'),options=find('#kit-options');
const viewport=matchMedia('(min-width:960px)');
const links=[...nav.querySelectorAll('a')];
function select(id){
 for(const link of links){
  if(link.hash==='#'+id)link.setAttribute('aria-current','location');
  else link.removeAttribute('aria-current');
 }
}
function jump(section){
 const target=section.matches('details')?section.querySelector('summary'):section;
 if(section.matches('details'))section.open=true;
 if(section===review)find('.compact-kit-summary').open=true;
 const panel=section===preview||section===review;
 if(viewport.matches&&panel){
  // This panel scrolls independently on wide screens.
  aside.scrollTop=section.getBoundingClientRect().top-aside.getBoundingClientRect().top+aside.scrollTop;
  if(aside.getBoundingClientRect().top>nav.getBoundingClientRect().bottom+12||aside.getBoundingClientRect().top<0)
   aside.scrollIntoView({block:'start',behavior:'instant'});
 }else{
  target.scrollIntoView({block:'start',behavior:'instant'});
  if(viewport.matches)aside.scrollTop=0;
 }
 if(target===section)target.tabIndex=-1;
 target.focus({preventScroll:true});
 select(panel?section.id:options.id);
}
for(const a of [...links,bar.querySelector('a[href="#kit-review"]')]){
 const section=find(a.hash);
 a.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();jump(section);
 });
}
let frame;
function track(){
 if(frame)return;
 frame=requestAnimationFrame(()=>{
  frame=0;
  if(viewport.matches)return;
  const edge=nav.getBoundingClientRect().bottom+Math.min(115,innerHeight*.2);
  select(review.getBoundingClientRect().top<=edge?review.id:preview.getBoundingClientRect().top<=edge?preview.id:options.id);
 });
}
addEventListener('scroll',track,{passive:true});
addEventListener('resize',track,{passive:true});
options.addEventListener('focusin',()=>select(options.id));
aside.addEventListener('focusin',e=>select(review.contains(e.target)?review.id:preview.id));
select(options.id);
if('ResizeObserver' in window){
 const measure=new ResizeObserver(()=>{
  main.style.setProperty('--buy-h',Math.ceil(bar.getBoundingClientRect().height)+'px');
  main.style.setProperty('--jump-h',Math.ceil(nav.getBoundingClientRect().height)+'px');
  track();
 });
 measure.observe(bar);measure.observe(nav);
}
const live=find('.u-live'),summary=find('#kit-summary');
const feedback=find('#copy-status');
const notice=document.createElement('div');
notice.className='u-notice';notice.hidden=true;
bar.prepend(notice);
function update(){
 live.textContent=[find('#summary-wiring'),find('#summary-shaft')].map(v=>v.textContent.trim()).filter(Boolean).join('   /   ')||'Les Paul wiring kit';
}
new MutationObserver(update).observe(summary,{childList:true,subtree:true});
update();
// Use the actual acknowledgement. Never infer a successful add from a click.
new MutationObserver(()=>{
 const message=feedback.textContent.trim();
 notice.hidden=!message.startsWith('Configuration added to your basket.');
 if(notice.hidden){notice.replaceChildren();return}
 const link=find('#view-basket').cloneNode(true);
 link.removeAttribute('id');link.removeAttribute('class');
 link.textContent='View basket →';
 const dismiss=document.createElement('button');
 dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Dismiss confirmation');
 dismiss.onclick=()=>{notice.hidden=true;find('#add-to-basket').focus({preventScroll:true})};
 notice.replaceChildren('Kit added',link,dismiss);
}).observe(feedback,{childList:true});
function enableEditing(){
for(const value of summary.querySelectorAll('dd[id^=summary-]')){
 const name=value.id.slice('summary-'.length);
 const key=['neck','bridge'].includes(name)?'caps':name;
 const section=key==='model'?find('#guitar-model')?.closest('details'):find('details[data-option="'+key+'"]');
 if(!section)continue;
 const edit=document.createElement('button');
 edit.type='button';edit.className='u-edit';edit.textContent='Edit';
 edit.setAttribute('aria-label','Edit '+value.previousElementSibling.textContent.trim().toLowerCase());
 edit.onclick=()=>jump(section);
 value.previousElementSibling.append(edit);
 const show=()=>{edit.hidden=!!section.closest('[hidden]:not(main)')};
 new MutationObserver(show).observe(section,{attributes:true,attributeFilter:['hidden']});show();
}
}
if(!main.hidden)enableEditing();
else{
 const ready=new MutationObserver(()=>{if(!main.hidden){ready.disconnect();enableEditing()}});
 ready.observe(main,{attributes:true,attributeFilter:['hidden']});
}
