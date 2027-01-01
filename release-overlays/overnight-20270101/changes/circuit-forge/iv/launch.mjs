// A comparison has its own typed link. Forge saves still contain only the guitar.
export const route=location.hash;
let host,dialog,bench,loading,trigger,returned;
const current=()=>host?.getInstrument();
function write(hash){
 if(!dialog?.open||location.hash===hash)return;
 try{history.replaceState(history.state,'',location.pathname+location.search+hash)}catch{/* The explicit Copy link still uses the current settings. */}
}
async function open(hash='',from){
 if(loading||dialog?.open)return;
 trigger=from||document.activeElement;
 returned=location.hash.startsWith('#pickups')?'':location.hash;
 loading=true;
 if(from)from.setAttribute('aria-busy','true');
 try{
  if(!bench){
   const {mount}=await import('./bench.mjs?v=254');
   dialog=document.getElementById('pickups');

   bench=mount(dialog,{current,write});
   dialog.addEventListener('keydown',e=>e.stopPropagation());
   dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    if(location.hash.startsWith('#pickups')){try{history.replaceState(history.state,'',location.pathname+location.search+returned)}catch{}}
    document.documentElement.classList.remove('iv-open');
    trigger?.focus?.({preventScroll:true});
   });
  }
  dialog.showModal();document.documentElement.classList.add('iv-open');bench.start(hash);
 }catch(e){
  dialog?.close();
  const n=document.createElement('p');n.className='iv-fail';
  n.textContent='Pickup Lab could not load. Check your connection and try again.';
  (from?.parentElement||document.body).append(n);
  setTimeout(()=>n.remove(),6000);
 }finally{loading=false;from?.removeAttribute('aria-busy')}
}
function button(text,title,cls){
 const b=document.createElement('button');
 b.type='button';b.className=cls;b.textContent=text;b.title=title;b.setAttribute('aria-haspopup','dialog');
 b.onclick=()=>open('',b);return b;
}
export function attach(api){
 host=api;
 const root=api.shell.node,top=api.shell.appbar.querySelector('strong');
 if(top)top.textContent='Signal Forge IV';
 const tab=root.querySelector('[aria-controls="sf-instrument"]');
 if(tab&&!root.querySelector('.iv-tab'))tab.after(button('Pickups','Open Pickup Lab · compare wiring and listen','iv-tab'));
 const source=root.querySelector('.sf-source');
 if(source&&!source.querySelector('.iv-trigger'))source.append(button('Pickup Lab · split, parallel & active ↗','Open Pickup Lab','iv-trigger'));
 if(source&&!source.querySelector('[data-v-study]')){
  const v=document.createElement('a');v.href='/lab/signal/';v.dataset.vStudy='';v.className='iv-trigger';
  v.target='_blank';v.rel='noopener';v.textContent='Signal Forge V · Compare circuits →';source.append(v);
 }
 if(bench){bench.sources();bench.refreshURL()}
}
window.addEventListener('hashchange',()=>{
 if(location.hash.startsWith('#pickups')){
  if(dialog?.open)bench.start(location.hash);else open(location.hash);
 }else dialog?.close();
});
if(route.startsWith('#pickups')){
 const enter=()=>open(route);
 // Wait until Forge has established the underlying instrument and its URL.
 if(document.readyState==='complete')enter();else window.addEventListener('load',enter,{once:true});
}

