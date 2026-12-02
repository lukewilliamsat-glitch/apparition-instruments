export const chapterForProgress=progress=>Math.min(3,Math.max(0,Math.floor(Math.min(1,Math.max(0,progress))*4)));

const section=globalThis.document?.querySelector('#signal-forge');
if(section){
  function start(){
    import('./circuit-forge/home-analysis.mjs?v=118').then(({mountHomepageAnalysis})=>{
      mountHomepageAnalysis(section,chapterForProgress);
    }).catch(()=>{
      const fallback=document.createElement('p');
      fallback.className='forge-reveal-unavailable';
      fallback.textContent='Live analysis is unavailable. Open Signal Forge to continue.';
      section.querySelector('.forge-reveal-bottom').before(fallback);
    });
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();start();}
    },{rootMargin:'600px'});
    observer.observe(section);
  }else start();
}
