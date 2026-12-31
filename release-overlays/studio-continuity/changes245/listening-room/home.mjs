// Preserve the original artwork and its two deep links without Web Audio.
const stage=document.querySelector('#monolith .listen72 .listen-stage');
if(stage){
 const open=()=>import('./audition.mjs?v=245').then(({mount})=>mount(stage)).catch(()=>{});
 if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(e=>e.isIntersecting)){observer.disconnect();open()}
  },{rootMargin:'550px'});
  observer.observe(stage);
 }else open();
}
