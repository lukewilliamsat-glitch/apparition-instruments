let link=document.querySelector('[data-lab-link]');
function follow(){
 if(!link)return;
 const ref=document.querySelector('a[data-study]');
 if(ref&&['response','projects'].includes(ref.dataset.study)){
  const hash=location.hash;
  ref.href='/lab/'+ref.dataset.study+'/'+(hash.length<420&&/^#pickups[12]\/[01]\/[-a-zA-Z0-9.,/]+$/.test(hash)?hash:'')
 }
 const slug=location.pathname.match(/^\/products\/([a-z0-9_-]+)\/?$/i)?.[1];
 if(slug)link.href='/lab/upgrade/?part='+encodeURIComponent(slug);
 if(link.dataset.labLink==='signal')link.href='/lab/signal/'+(/^#pickups[12]\//.test(location.hash)?location.hash:'');
}
follow();
window.addEventListener('hashchange',follow);
link?.addEventListener('click',follow);
document.querySelector('a[data-study]')?.addEventListener('click',follow);

// The catalogue and product renderers rebuild the main region after data arrives.
if(/^\/(components|products)\//.test(location.pathname)){
 const attach=()=>{
  if(document.querySelector('main [data-lab-link]'))return;
  const title=document.querySelector('main h1');
  if(!title)return;
  if(!link){
   link=document.createElement('a');link.href='/lab/upgrade/';link.dataset.labLink='upgrade';
   link.textContent=location.pathname.startsWith('/products/')?'Check fit, save or review →':'Check fit & build a package →';
  }
  follow();
  // The product heading is inside the live detail panel. Ignore the loading title.
  if(title.closest('#product-detail'))(title.closest('.product-identity')||title).after(link);
  else (title.parentElement.querySelector('p')||title).after(link);
 };
 attach();
 const main=document.querySelector('main');if(main)new MutationObserver(attach).observe(main,{childList:true,subtree:true})
}
