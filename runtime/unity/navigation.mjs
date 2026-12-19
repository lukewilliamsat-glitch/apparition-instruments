// A mouse enters the disclosure before its click. The site's hover handler opens it
// on entry, so the first click would immediately close it. Only consume that click.
const menu=document.querySelector('.site-header .nav-components');
if(menu){
 const toggle=menu.querySelector('summary');
 let openedOnHover=false;
 menu.addEventListener('pointerenter',event=>{
  if(event.target!==menu)return;
  openedOnHover=event.pointerType==='mouse'&&!menu.open&&matchMedia('(hover:hover) and (min-width:1181px)').matches;
 },true);
 menu.addEventListener('pointerleave',()=>{openedOnHover=false});
 menu.addEventListener('toggle',()=>{if(!menu.open)openedOnHover=false});
 toggle.addEventListener('click',event=>{
  if(openedOnHover&&menu.open&&event.detail>0)event.preventDefault();
  openedOnHover=false;
 });
}
