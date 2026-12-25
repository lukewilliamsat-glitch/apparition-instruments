// Match common workshop notation against the article metadata and visible text.
// Capacitors with explicit units use a common µF spelling, e.g. 22 nF → 0.022.
export function normaliseGuideQuery(value) {
 return value.toLowerCase().replace(/[µμ]/g,'u').replaceAll('ω','ohm').replace(/[’']/g,'')
  .replace(/\bcolor/g,'colour')
  .replace(/(\d*\.\d+|\d+)\s*([unp])f\b/g, (_,n,u) => String(Number(n) / ({u:1,n:1000,p:1000000})[u]))
  .replace(/(\d*\.\d+|\d+)\s*(?:([km])(?:\s*ohms?)?|ohms?)\b/g,
   (_,n,unit)=>String(unit==='m'?Number(n)*1000:unit==='k'?Number(n):Number(n)/1000)+'k')
  .replace(/(^|[^a-z0-9.])(\d*\.\d+)\b/g,(_,prefix,n)=>prefix+String(Number(n)))
  .replace(/\.(?!\d)/g,' ').replace(/[^a-z0-9.]+/g,' ').trim();
}
export function mountHubSearch(doc=document) {
 const byId = id => doc.getElementById('hub-' + id);
 const input = byId('search'), topic = byId('topic'), reset = byId('reset'), link = byId('permalink');
 const savedButton=byId('saved'), key='apparition.hub.bookmarks.v1';
 let savedOnly=false;
 const read=()=>{
  try{
   const raw=localStorage.getItem(key);
   const list=raw===null?[]:JSON.parse(raw);
   if(!Array.isArray(list))return null;
   return new Set(list.filter(path=>known.has(path)));
  } catch{return null}
 };
 const known=new Set();
 let saved=new Set();
 const cards = [...doc.querySelectorAll('[data-search]')].map(card=>({
  card, words:normaliseGuideQuery(card.dataset.search + ' ' + card.textContent)
 }));
 if(savedButton){
  savedButton.hidden=false;
  savedButton.onclick=()=>{savedOnly=!savedOnly;filter()};
  for(const item of cards) {
   const a=item.card.querySelector('h3 a');
   item.path=a.getAttribute('href');
   known.add(item.path);
   const b=doc.createElement('button');
   b.type='button';b.className='keep-guide';
   b.setAttribute('aria-label','Save on this device · '+a.textContent);
   b.onclick=()=>{
    const next=read();
    if(!next){byId('count').textContent='This browser cannot read saved guides. No changes made.';return}
    if(next.has(item.path))next.delete(item.path);else next.add(item.path);
    try{localStorage.setItem(key,JSON.stringify([...next]));saved=next;filter()}
    catch{byId('count').textContent='This browser cannot save guides.'}
   };
   item.card.append(b);item.b=b;
  }
  saved=read()??saved;
  doc.defaultView.addEventListener('storage',e=>{if(!e.key||e.key===key)refresh()});
 }
 function refresh(){
  if(savedButton)saved=read()??saved;
  filter();
 }
 function filter() {
  const terms = normaliseGuideQuery(input.value).split(' ').filter(Boolean);
  let count = 0;
  // Capture the row before hiding it can move focus back to the document.
  const current=cards.findIndex(({card})=>card.contains(doc.activeElement));
  if(savedButton){
   savedButton.setAttribute('aria-pressed',String(savedOnly));
   savedButton.textContent=(savedOnly?'Show all guides':'Saved on this device')+' · '+saved.size;
  }
  for(const {card,words,b,path} of cards) {
   const keep=saved.has(path);
   if(b){b.setAttribute('aria-pressed',String(keep));b.textContent=keep?'✓ Saved':'+ Save'}
   const matchTopic=topic.value==='all'||(topic.value.startsWith('legacy-')?topic.value.slice(7)===card.dataset.legacy:card.dataset.topic===topic.value);
   // Numeric component values are whole tokens. A 250k pot is not a 50k pot.
   card.hidden = !matchTopic || (savedOnly&&!keep) || !terms.every(t=>
    /^\d+(?:\.\d+)?k$|^\d+\.\d+$/.test(t)?(' '+words+' ').includes(' '+t+' '):words.includes(t));
   if(!card.hidden) count++;
  }
  if(current>=0&&cards[current].card.hidden){
   const visible=item=>!item.card.hidden;
   const neighbour=cards.slice(current+1).find(visible)||cards.slice(0,current).reverse().find(visible);
   (neighbour?.b||savedButton||input).focus();
  }
  byId('count').textContent = count + (count === 1 ? ' matching guide' : ' matching guides');
  byId('empty').hidden = count > 0;
  if(savedButton) byId('empty').textContent=savedOnly&&!saved.size?'Use + Save beside a guide to keep it in this browser.':'No matching guides. Try another term or clear the filters.';
  if (reset && link) {
   reset.hidden = !savedOnly && !input.value && topic.value === 'all'; link.hidden=savedOnly||reset.hidden;
   const next = new URL(doc.location.pathname,doc.location.href);
   if(input.value.trim()) next.searchParams.set('q',input.value.trim());
   if(topic.value !== 'all') next.searchParams.set('topic',topic.value);
   next.hash = 'topics-title';
   link.href = next.href;
  }
 }
 const params = new URLSearchParams(doc.location.search);
 const prior=params.get('topic');
 const legacy={pots:'Potentiometers',tone:'Tone controls',bleed:'Treble bleeds',wire:'Wiring',pickup:'Pickups',fix:'Troubleshooting',basics:'First principles'};
 if(prior?.startsWith('legacy-')&&Object.hasOwn(legacy,prior.slice(7)))topic.add(new Option(legacy[prior.slice(7)],prior));
 if (params.has('q')) input.value = params.get('q').slice(0,100);
 if ([...topic.options].some(o=>o.value===params.get('topic'))) topic.value = params.get('topic');
 reset?.addEventListener('click',()=>{
  savedOnly=false;input.value='';topic.value='all';filter();input.focus();
  // Clear shared filters on reload. Keep unrelated study parameters and state.
  const url=new URL(doc.location.href);
  if(url.searchParams.has('q')||url.searchParams.has('topic')){
   url.searchParams.delete('q');url.searchParams.delete('topic');
   try{history.replaceState(history.state,'',url)}catch{}
  }
 });
 input.addEventListener('input',filter);
 topic.addEventListener('change',filter);
 doc.defaultView.addEventListener('pageshow',refresh);
 filter();
 return filter;
}
if(typeof document!=='undefined'&&document.querySelector('#hub-search'))mountHubSearch();

// Educational navigation only. No circuit model, account, storage or network call.
export function mountHubSignal(doc=document){
 const panels=doc.querySelector('.hub-signal-panels'),links=[...doc.querySelectorAll('[data-signal-step]')];
 if(!panels||panels.dataset.mounted)return null;panels.dataset.mounted='true';
 const media=doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
 let active='pickup';
 function show(id){if(!links.some(a=>a.dataset.signalStep===id))return;active=id;const reduced=media.matches;panels.classList.toggle('is-enhanced',!reduced);
  for(const panel of panels.querySelectorAll('[data-signal-panel]'))panel.hidden=!reduced&&panel.dataset.signalPanel!==id;
  for(const link of links){if(link.dataset.signalStep===id)link.setAttribute('aria-current','step');else link.removeAttribute('aria-current');}
  for(const stage of doc.querySelectorAll('[data-signal-stage]'))stage.dataset.active=String(stage.dataset.signalStage===id);
 }
 for(const link of links){link.addEventListener('focus',()=>show(link.dataset.signalStep));link.addEventListener('pointerenter',()=>show(link.dataset.signalStep));link.addEventListener('click',event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button>0)return;
  show(link.dataset.signalStep);
  if(!media.matches)event.preventDefault();
 });}
 const followHash = () => {
  const match = links.find(link=>link.hash === doc.location.hash);
  if (match) show(match.dataset.signalStep);
 };
 media.addEventListener('change',()=>show(active));
 doc.defaultView.addEventListener('hashchange',followHash);
 show(active);followHash();return {show};
}
if(typeof document!=='undefined')mountHubSignal();
