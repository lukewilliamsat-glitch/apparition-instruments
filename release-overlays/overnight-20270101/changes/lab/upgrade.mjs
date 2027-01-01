import {$,esc,select,num,input,btn,actions,money,tell,uid,device,fail} from './ui.mjs';
import {catalogueModule,listed} from './parts.mjs';
import {validShelf,compatibility,quote} from './upgrade-model.mjs';
import {shelf,shelfView,api,customer} from './shelf.mjs';
import {diagram} from './lessons.mjs';
import {createPublicComponentRepository} from '../backend/component-data.mjs?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb';
import {imageSource} from '../admin/images.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {isDemandImage,mountDemandImage,disposeDemandImages} from '../backend/demand-image-presentation.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
const root=$('#lab');
async function main(){
 const store=device('lists',{wishes:[],baskets:[]},validShelf);
 const rows=listed((await catalogueModule()).catalogue);
 const {commit,snapshot}=await import('./package.mjs');
 const requested=new URLSearchParams(location.search).get('part')?.toLowerCase();
 let selected=rows.find(x=>x.id.toLowerCase()===requested)||rows[0];
 const rig={source:'passive',pot:500,cap:22,shaft:'any',taper:'any',length:'',hole:'',depth:'',width:''};
 let lines=[],epoch=0;
 const find=id=>rows.find(p=>p.id===id);
 root.innerHTML=`<div class="stack"><div class="split"><div class="stack">
 <section class="box"><h2>Guitar targets</h2>
 <form id="rig">${select('source','Electronics',{passive:'Passive',active:'Active'},rig.source)}
 <div class="fields">${select('pot','Pot · kΩ',{'25':'25','250':'250','300':'300','500':'500','1000':'1000'},500)}
 ${select('cap','Tone cap · nF',Object.fromEntries([10,15,22,33,47,68,100].map(n=>[n,n])),22)}
 ${select('shaft','Shaft',{any:'Either',short:'Short',long:'Long'})+select('taper','Taper',{any:'Either',audio:'Audio',linear:'Linear'})}</div>
 <details><summary>Pot clearances · mm</summary><p>Include washers and nut in the required thread length. Allow room for wiring.</p><div class="fields">${Object.entries({length:'Thread needed',hole:'Mounting hole',depth:'Cavity depth',width:'Body space'}).map(([k,t])=>input(k,t,'','type="number" step=".001" min=".001" max="999"')).join('')}</div></details></form></section>
 <section class="box" id="package"></section>
 <section class="box" id="lists"></section>${shelfView}
 </div><div class="stack">
 <section class="box"><div class="line"><h2>Inspect a part</h2><a href="/components/">All components</a></div>
 ${select('product','Individual listing',Object.fromEntries(rows.map(x=>[x.id,x.name])),selected?.id)}
 <div id="part"></div></section>
 <section class="box" id="reviews"></section></div></div></div>`;
 function inspect(){
  const p=selected;epoch++;disposeDemandImages($('#part'));
  if(!p){$('#part').textContent='No individual listings available.';return}
  $('[name=product]').value=p.id;
  const art=diagram(p.kind==='pot'?'pot':p.kind==='cap'?'cap':'bleed');
  $('#part').innerHTML=`<div class="line row"><b>${esc(p.sku)}</b><span class="stat">${money(p.price)}</span></div>
  <div id="photo" class="photo">${art}</div><div class="actions row">${btn('zoom','Inspect photograph')}<a href="/products/${encodeURIComponent(p.id.toLowerCase())}/">Product details</a><a href="/lab/aftercare/?job=${p.kind==='cap'?'cap':p.kind==='pot'?'pot':'bleed'}">Installation guide</a>${p.kind==='pot'?'<a href="/lab/taper/">Compare pot tapers</a>':''}<span id="wish"></span></div>
  <details><summary>Technical sketch and specifications</summary>${art}<p>Concept only. Check the manufacturer drawing for dimensions and terminal orientation.</p>
  <table><tbody>${Object.entries(p.specs).map(([key,value])=>`<tr><th>${esc(key)}</th><td>${esc(value)}</td></tr>`).join('')}</tbody></table></details>
  <div id="fit"></div><form data-do="add" class="fields">${num('qty','Quantity',1,1,99,1)}<button style="align-self:end" class="primary">Add to package</button></form>
  <h3>Goes with this part</h3><div id="also"></div>`;
  reviews();draw()
 }
 function draw(){
  const p=selected,book=store.data;
  if(p){
   const c=compatibility(p,rig);
   $('#fit').innerHTML=`<p class="${c.ok?'mint':'note'}">${c.ok?'Matches selected electrical targets. Physical fit still needs checking.':esc(c.issues.join(' · '))}</p><small>${esc(c.checks.join(' '))}</small>`;
   $('[data-do=add] button').disabled=!c.ok||!(p.stock>0&&p.price>0);
   if(!p.stock)$('#fit').insertAdjacentHTML('beforeend','<p>Currently unavailable</p>');
   $('#wish').innerHTML=btn('wish',book.wishes.includes(p.id)?'Remove from wishlist':'Save to wishlist',p.id);
   const suggestions=['pot','cap','bleed'].filter(k=>k!==p.kind).flatMap(k=>rows.filter(x=>x.kind===k&&x.stock>0&&x.price>0&&compatibility(x,rig).ok&&!lines.some(l=>l.id===x.id)).sort((a,b)=>a.price-b.price).slice(0,2));
   $('#also').innerHTML=suggestions.length?`<p>Other part types matching your targets, lowest price first in each group. Choose one network per volume control.</p><div class="stack">${suggestions.map(x=>btn('view',x.name+' · '+money(x.price),x.id)).join('')}</div>`:'No further matching suggestions.'
  }
  let estimate,error;
  try{estimate=quote(rows,lines,rig)}catch(e){error=e.message}
  $('#package').innerHTML=`<h2>My package</h2>
   ${lines.map(l=>`<div class="row"><b>${esc(find(l.id)?.name||l.id)} × ${l.quantity}</b><div class="line"><small>${find(l.id)&&compatibility(find(l.id),rig).ok?money(find(l.id).price*l.quantity):'Review fit'}</small>${btn('remove','Remove',l.id)}</div></div>`).join('')}
   ${estimate?`<p class="stat">${money(estimate.total)}</p><small>Parts only. Prices and availability rechecked before adding. No reservations.</small><div class="actions rule">${btn('addBasket','Add package to basket','','primary')+btn('plan','Cost in service book')}</div>`:`<p>${esc(error)}</p>`}
   <form class="stack rule" data-do="save">${input('name','Save as')}${select('scope','What to save',{package:'This package',basket:'My current basket'},lines.length?'package':'basket')}<button>Save copy</button></form>
   <a href="/basket/">Review basket</a>`;
  $('#lists').innerHTML=`<h2>Saved on this device</h2><h3>Wishlist</h3>${book.wishes.map(id=>`<div class="actions row">${find(id)?btn('view',find(id).name,id):'Unlisted · '+esc(id)}${btn('wish','Remove',id)}</div>`).join('')||'<p>Save a part to compare later.</p>'}
   <h3>Packages & baskets</h3>${book.baskets.map(b=>`<div class="row"><b>${esc(b.title)}</b> · ${b.kind}<p>${b.items.map(x=>esc(find(x.sku||x.id)?.name||x.product||x.id)+' × '+x.quantity).join(' · ')}</p><div class="actions">${btn('restore',b.kind==='package'?'Load package':'Replace basket',b.id)+btn('forget','Delete',b.id)}</div></div>`).join('')||'<p>No saved copies yet.</p>'}`
 }
 function reviews(){
  $('#reviews').innerHTML=`<h2>Player reviews</h2><div id="published">${btn('read','Read approved reviews')}</div>
   <details><summary>Write a review</summary><p>A confirmed account is required. One review per part. Editing sends it back to moderation. Do not include personal information.</p>
   <form data-do="review" class="stack">${select('stars','Rating',{5:'5 / 5',4:'4 / 5',3:'3 / 5',2:'2 / 5',1:'1 / 5'},5)}
   <label>What did you fit and how did it perform?<textarea name="body" required minlength="10" maxlength="1200" rows="4"></textarea></label>
   <div class="actions"><a href="/account/" target="_blank" rel="noopener">Sign in</a><button>Submit for moderation</button></div></form></details>`;
 }
 $('#rig').addEventListener('submit',e=>e.preventDefault());
 $('#rig').addEventListener('input',e=>{rig[e.target.name]=e.target.value;epoch++;draw()});
 $('[name=product]').onchange=e=>{selected=find(e.target.value);inspect()};
 actions(root,{
  ...shelf('lists',store,draw),
  view(id){selected=find(id);inspect();$('[name=product]').focus()},
  wish(id){const book=store.data;book.wishes=book.wishes.includes(id)?book.wishes.filter(k=>k!==id):[...book.wishes,id];store.save(book);draw();tell('Wishlist updated.')},
  add(d){
   if(!$('#rig').reportValidity())return;
   const old=lines.find(x=>x.id===selected.id),next=lines.filter(x=>x!==old).concat({id:selected.id,quantity:(old?.quantity||0)+Number(d.qty)});
   quote(rows,next,rig);lines=next;epoch++;draw();tell('Part added to the package.')
  },
  remove(id){lines=lines.filter(l=>l.id!==id);epoch++;draw()},
  async addBasket(){
   if(!$('#rig').reportValidity())return;
   const before=epoch,estimate=quote(rows,lines,rig);
   await commit({lines,rig,estimate,current:()=>epoch===before});
   epoch++;tell('Package added to your basket. Review quantities and prices before checkout.')
  },
  plan(){
   const q=quote(rows,lines,rig);sessionStorage.setItem('apparition.pack.plan',JSON.stringify({cost:q.total,name:q.resolved.map(x=>x.quantity+' × '+x.name).join(', ').slice(0,150)}));location.assign('/lab/service/')
  },
  async save(d){
   const book=store.data,items=d.scope==='basket'?await snapshot():lines;
   if(!items.length||!d.name.trim())throw Error('Choose a non-empty selection and give it a name.');
   book.baskets.unshift({id:uid(),title:d.name.trim(),kind:d.scope,items});store.save(book);draw();tell('Saved a separate copy on this device.')
  },
  forget(id){const book=store.data;book.baskets=book.baskets.filter(x=>x.id!==id);store.save(book);draw()},
  async restore(id){
   const b=store.data.baskets.find(x=>x.id===id),before=epoch;
   if(b.kind==='package'){lines=b.items.map(({id,quantity})=>({id,quantity}));epoch++;draw();tell('Package loaded. Recheck the guitar targets.');return}
   if(!confirm('Replace the current basket with this saved copy? Review prices, kits and offers in the basket afterwards.'))return;
   await commit({restore:b.items,current:()=>epoch===before&&store.data.baskets.some(x=>x.id===id)});epoch++;tell('Basket restored. Review current pricing and offers in your basket.')
  },
  async zoom(_,el){
   const host=$('#photo'),p=selected;
   if(!host.dataset.requested){
    const value=await createPublicComponentRepository().imageFor(p.id);if(!host.isConnected)return;
    const fallback=host.firstElementChild;
    if(isDemandImage(value)){host.replaceChildren();mountDemandImage(host,value,{alt:p.name,className:'product-photo',fallback,immediate:true})}
    else{
     const src=imageSource(value);if(!src||!/^data:image\/(png|webp|jpeg);base64,|^https:\/\//.test(src))throw Error('Photograph unavailable. Showing the technical sketch.');
     const img=new Image();img.alt=p.name;img.referrerPolicy='no-referrer';img.src=src;await img.decode();host.replaceChildren(img)
    }
    host.dataset.requested='true';host.onpointermove=e=>{const b=host.getBoundingClientRect();host.style.setProperty('--centre',100*(e.clientX-b.x)/b.width+'% '+100*(e.clientY-b.y)/b.height+'%')};el.textContent='Magnify detail';return
   }
   el.textContent=host.classList.toggle('close')?'Full photograph':'Magnify detail'
  },
  async read(){
   const p=selected,box=$('#published'),entries=await api('rpc/ai_lab_public_reviews',null,{part_id:p.id});
   if(!box.isConnected)return;
   if(!Array.isArray(entries))throw Error('Reviews unavailable.');
   box.innerHTML=entries.length?`<strong>${(entries.reduce((v,e)=>v+e.stars,0)/entries.length).toFixed(1)} / 5 · latest ${entries.length}</strong>`+entries.map(e=>`<div class="row"><b>${esc(e.stars)} / 5</b><p>${esc(e.body)}</p></div>`).join(''):'<p>No approved reviews yet.</p>'
  },
  async review(d,form){
   const p=selected,u=await customer();if(!form.isConnected)return;
   const ok=await api('rpc/ai_lab_review',u,{part_id:p.id,rating:+d.stars,comment_text:d.body.trim()});
   if(ok!==true)throw Error('Submission not confirmed.');
   form.reset();tell('Review submitted for moderation.')
  }
 });
 const incoming=new URLSearchParams(location.search).get('plan');
 if(incoming){
  try{
   const {receive,stagingKey}=await import('./build/model.mjs');
   const pending=sessionStorage.getItem(stagingKey);
   if(!pending)throw Error('Reopen your list from the parts planner.');
   const {catalogue:fresh}=await import('../workshop/studio/shop-io.mjs');
   const latest=listed((await fresh(false)).records);
   receive(pending,incoming,latest,Date.now());
   const transfer=receive(pending,incoming,rows,Date.now());
   sessionStorage.removeItem(stagingKey);
   Object.assign(rig,transfer.targets);
   for(const [name,value] of Object.entries(rig))$('#rig').elements.namedItem(name).value=value;
   lines=transfer.lines;selected=find(lines[0].id);epoch++;
   tell('Controls loaded. Review physical fit and total before adding to your basket.')
  }catch(e){tell('Transfer stopped. '+e.message)}
  history.replaceState(null,'',location.pathname)
 }
 inspect();
 if(requested&&selected?.id.toLowerCase()!==requested)tell('The linked listing is unavailable. Showing the first available part.')
}
main().catch(e=>fail(new Error('Could not open the builder. '+e.message)))
