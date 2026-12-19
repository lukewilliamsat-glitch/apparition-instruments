// Keep the Workshop's original SVG paths, still image and pause control.
// Animate whole dash periods so the loop cannot jump at the seam.
const page=document.querySelector('.vc-workshop');
const silk=page.querySelector('.im-interlude svg');
if(silk.animate&&'IntersectionObserver' in window){
 const animations=[];
 for(const [i,path] of [...silk.querySelectorAll('path')].entries()){
  if((i+1)%5===0){
   const highlight=i===9;
   const speed=highlight?6200:1240;
   animations.push(path.animate([{strokeDashoffset:'0'},{strokeDashoffset:highlight?'-100':'-12'}],
    {duration:speed,iterations:Infinity,delay:-i*185}));
  }
  animations.push(path.animate([{transform:'translateY(-5px)'},{transform:'translateY(5px)'}],
   {duration:2300+i*40,direction:'alternate',iterations:Infinity,easing:'ease-in-out',delay:-i*350}));
 }
 let inView=false;
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 function update(){
  const play=inView&&!document.hidden&&!calm.matches&&!navigator.connection?.saveData&&!page.classList.contains('im-still');
  for(const effect of animations)play?effect.play():effect.pause();
 }
 new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;update()}).observe(silk);
 new MutationObserver(update).observe(page,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',update);
 calm.addEventListener('change',update);
 update();
}
