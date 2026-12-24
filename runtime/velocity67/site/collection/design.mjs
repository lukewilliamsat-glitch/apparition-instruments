import {createPublicComponentRepository} from '../backend/component-data.mjs?build=sentinel77a-c1';
import {imageSource} from '../admin/images.mjs?build=sentinel77a-c1';
import {illustration} from './physical.mjs';
const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
function button(t,fn){const b=el('button','',t);b.type='button';b.onclick=fn;return b}
function link(t,url){const a=el('a','',t);a.href=url;return a}
const shape={
 capacitors:'M32 43 Q32 29 47 29 H173 Q188 29 188 43 V83 Q188 97 173 97 H47 Q32 97 32 83 Z M42 94 V139 M178 94 V139 M34 83 Q42 92 56 92 H166 Q182 92 186 83 M45 36 H170',
 potentiometers:'M95 40 V10 H125 V40 M110 10 V30 M88 40 H132 V59 H88 Z M88 46 H132 M88 52 H132 M58 59 H162 V108 H58 Z M58 98 H162 M72 108 V134 H85 V108 M104 108 V134 H116 V108 M135 108 V134 H148 V108',
 'treble-bleeds':'M12 75 H45 V36 H102 M102 17 V55 M118 17 V55 M118 36 H175 V75 H208 M45 75 V110 H74 L80 98 92 122 104 98 116 122 128 98 140 122 146 110 H175 V75'
};
function drawing(p,small=false){
 const file=illustration(p.category,p.specs,!p.id&&!p.specs);
 if(!file)return schematic(p,small);
 const fig=el('div','drawing physical'),art=el('span','cutout');
 art.style.backgroundImage='url("/collection/art/'+file+'")';art.style.setProperty('--physical-art',art.style.backgroundImage);art.setAttribute('aria-hidden','true');fig.append(art);
 if(!small){const s=p.specs||{};fig.append(el('span','',[s.Resistance||s.Capacitor,s.Resistor,s.Topology].filter(Boolean).join(' · ')),el('small','','Illustration · not to scale'))}
 return fig;
}
function schematic(p,small=false){
 const s=p.specs||{},c=p.category,bleed=c==='treble-bleeds',parallel=s.Topology==='Capacitor + resistor in parallel';
 let path=shape[c]||'M40 25 H180 V125 H40 Z M60 48 H160 M60 75 H160 M60 102 H120';
 if(bleed&&!small){
 const series=illustration(c,s)==='treble-bleed-kinman-series-rc.svg';if(!parallel&&!series&&s.Topology!=='Capacitor only')return null;
 if(series)path='M12 75H56M56 53V97M70 53V97M70 75H90L97 64L109 86L121 64L133 86L145 64L152 75H208';else if(!parallel)path='M12 75 H102 M102 52 V98 M118 52 V98 M118 75 H208';
 }
 const fig=el('div','drawing');
 fig.innerHTML='<svg viewBox="0 0 220 150" aria-hidden="true"><path stroke="currentColor" stroke-width="'+(small?3.5:1.6)+'" fill="none" d="'+path+'"/></svg>';
 if(!small){
 const label=bleed?[s.Capacitor,s.Resistor].filter(Boolean).join(' · '):[s.Series,s.Value||s.Resistance,s.Voltage].filter(Boolean).join(' · ');
 fig.append(el('span','',label),el('small','',bleed?s.Topology:'Illustration · not to scale'));
 }
 engrave(fig,p,small);return fig
}
function finish(main){
 const end=el('section','closing');end.append(el('strong','','Specifications first. Claims second.'),link('Luthier Hub ↗','/luthier-hub/'),link('Ask the workshop →','/contact/'));main.append(end);
 motion(main)
}
// Catalogue content is authoritative; typography adapts to its length.
function heading(node,p){
 if(!node)return;
 node.textContent=p.productTitle?.trim()||p.name;
 const length=node.textContent.length;
 node.dataset.length=length>40?'long':length>23?'medium':'short';
}
// Deliberately restricted text formatting: construct DOM nodes, never HTML from catalogue inputs.
export function formatDescription(node,value){
 const doc=node.ownerDocument;
 const container=doc.createElement('div');container.className='product-description formatted-description';
 function inline(parent,text){
  const matcher=/\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_/g;
  let start=0;
  for(const match of text.matchAll(matcher)){
   parent.append(doc.createTextNode(text.slice(start,match.index)));
   const part=doc.createElement(match[1]||match[2]?'strong':'em');part.textContent=match[1]||match[2]||match[3]||match[4];parent.append(part);start=match.index+match[0].length;
  }
  parent.append(doc.createTextNode(text.slice(start)));
 }
 let paragraph=null,list=null;
 for(const line of String(value??'').replace(/\r\n?/g,'\n').split('\n')){
  if(!line.trim()){paragraph=null;list=null;continue;}
  const bullet=line.match(/^\s*([-+*]|\d+\.)\s+(.+)$/),head=line.match(/^\s*#{1,6}\s+(.+)$/);
  if(bullet){
   paragraph=null;const tag=/\d/.test(bullet[1])?'ol':'ul';if(list?.localName!==tag){list=doc.createElement(tag);container.append(list);}
   const li=doc.createElement('li');inline(li,bullet[2]);list.append(li);continue;
  }
  list=null;if(head){paragraph=null;const h=doc.createElement('h3');inline(h,head[1]);container.append(h);continue;}
  if(!paragraph){paragraph=doc.createElement('p');container.append(paragraph);}else paragraph.append(doc.createElement('br'));
  inline(paragraph,line);
 }
 node.replaceWith(container);return container;
}
function frame(box,img){
 box.dataset.surface='ivory';
 function inspect(){
  // Sample only the corners of readable assets. The displayed image is untouched.
  try{
   const c=document.createElement('canvas');c.width=c.height=12;
   const g=c.getContext('2d');g.drawImage(img,0,0,12,12);
   const corners=[[0,0],[11,0],[0,11],[11,11]].map(([x,y])=>g.getImageData(x,y,1,1).data);
   box.dataset.surface=corners.every(v=>v[3]<16)?'clear':corners.every(v=>v[0]+v[1]+v[2]<255)?'slate':'ivory';
  }catch{/* Cross-origin photography retains the neutral mount. */}
 }
 img.addEventListener('load',inspect);
 if(img.complete&&img.naturalWidth)inspect();
}
function engrave(fig,p,small){
 const svg=fig.querySelector('svg'),s=p.specs||{},ns=svg.namespaceURI;
 function mark(tag,attrs,t=''){
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  n.textContent=t;svg.append(n);return n;
 }
 function text(x,y,t,size=11){
  if(t){const attrs={x,y,'font-size':size,'text-anchor':'middle',fill:'currentColor'};if(String(t).length*size*.67>126){attrs.textLength=126;attrs.lengthAdjust='spacingAndGlyphs';}return mark('text',attrs,t);}
 }
 const line=(d,w=1)=>mark('path',{d,stroke:'currentColor','stroke-width':w,fill:'none'});
 if(p.category==='capacitors'){
  line('M38 84Q36 81 36 69V44Q36 33 49 33H171Q184 33 184 44V79 M39 97V139H42M181 97V139H178 M40 88H180',small?2:1);
  if(!small){
   for(let i=0;i<9;i++)line('M'+(43+16*i)+' 36l-6 9 M'+(50+16*i)+' 78l-6 8',.5);
   text(110,56,[p.manufacturerShort||p.manufacturer,s.Series].filter(Boolean).join(' '),12);
   text(110,72,[s.Value,s.Voltage].filter(Boolean).join('  '));
   line('M24 19H196M32 14V26M188 14V26M17 29V97M11 29H23M11 97H23M35 139H49M171 139H185',.7);
  }
 }else if(p.category==='potentiometers'){
  line('M99 10V37M104 10V37M116 10V37M121 10V37 M86 55H134 M62 64H158M62 103H158 M64 65V96M156 65V96 M68 65V96M152 65V96',small?2:1);
  if(!small)text(110,85,s.Resistance);
 }else if(p.category==='treble-bleeds'&&!small){
  for(const cx of [9,211])mark('circle',{cx,cy:75,r:3,stroke:'currentColor',fill:'none','stroke-width':1.5});
  const parallel=s.Topology==='Capacitor + resistor in parallel';
  text(110,parallel?12:42,s.Capacitor);
  if(parallel){
   text(110,139,s.Resistor?.split(',')[0]);
   for(const cx of [45,175])mark('circle',{cx,cy:75,r:2.5,fill:'currentColor'});
  }
 }
 if(!small){const stroke=svg.querySelector('path');stroke.setAttribute('pathLength','1');stroke.classList.add('trace-line')}
}
function relatedCards(root,items,money){
 root.querySelectorAll('.product-related li').forEach((li,i)=>{
  const p=items[i];if(!p)return;
  const a=li.querySelector('a'),s=p.specs||{},name=el('strong','',a.textContent);
  heading(name,p);
  const art=drawing(p)||drawing(p,true);
  art.append(el('small','key','Illustration'));
  const meta=el('div','related-copy');
  meta.append(name,el('div','brief',[s.Value||s.Resistance||s.Capacitor,s.Voltage||s.Taper||s.Resistor].filter(Boolean).join(' · ')),
   el('b','',money(p.price)),el('small','',p.stock===0?'Out of stock':'In stock'));
  a.replaceChildren(art,meta);li.replaceChildren(a);
 });
}
function motion(main){
 const plate=main.querySelector('.plate'),visual=main.querySelector('.product-visual');
 const scene=plate||visual;
 if(!scene)return;
 const decorate=name=>{
  const layer=el('div',name);
  layer.setAttribute('aria-hidden','true');
  scene.prepend(layer);
 };
 if(plate){decorate('grid-layer');decorate('vellum')}
 decorate('datum');
 const mq=matchMedia('(min-width:900px) and (prefers-reduced-motion:no-preference)');
 let frame=0,last=-1;
 function move(){
  frame=0;
  const t=mq.matches?Math.min(1,Math.max(0,scrollY/(plate?375:510))):0;
  if(t===last)return;
  last=t;
  const eased=t*(2-t);
  scene.style.setProperty('--travel',eased.toFixed(4));
  scene.style.setProperty('--phase',t.toFixed(4));
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(move)}
 function setup(){
  removeEventListener('scroll',schedule);
  if(mq.matches)addEventListener('scroll',schedule,{passive:true});
  move()
 }
 mq.addEventListener('change',setup);setup();
 if('IntersectionObserver' in window){
  const watch=new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting){e.target.classList.add('engraved');watch.unobserve(e.target)}
  },{threshold:.12});
  main.querySelectorAll('.plate,.technical .drawing,.product-visual>.drawing,.band,.closing,.product-details h2,.product-related li,.technical h2,.product-learning,.product-support').forEach(n=>watch.observe(n));
 }
}
export function collection(products,names){
 const main=document.querySelector('main.components-main');if(!main)return;
 const rows=products.map(p=>({p,card:document.getElementById(p.id)})).filter(x=>x.card?.matches('article'));
 if(!rows.length){main.classList.add('wc');const intro=el('div','intro');intro.append(el('div','rule','Guitar electronics'),el('h1','','Components'),el('p','','No individual components are currently available.'));main.replaceChildren(intro);return;}
 rows.sort((a,b)=>Number(!!(b.p.hasImage||b.p.image))-Number(!!(a.p.hasImage||a.p.image)));
 const cats=[...new Set(rows.map(x=>x.p.category))].sort((a,b)=>Object.keys(shape).indexOf(a)-Object.keys(shape).indexOf(b));
 const first=rows.find(x=>x.p.specs?.Series==='715P'&&(x.p.hasImage||x.p.image))?.p||rows[0].p;
 
 const intro=el('div','intro');
 intro.innerHTML='<div><div class="rule">Guitar electronics</div><h1>Components</h1><em>Precision parts for articulate, musical instruments.</em><p>Compare values, check dimensions and choose the parts that fit your guitar and wiring.</p></div>';
 if(cats.length===1)intro.querySelector('h1').textContent=names[cats[0]];
 const plate=el('div','plate'),ref=el('div','ref');
 for(const x of ['Workshop reference','Fig. 01',first.manufacturerShort||first.manufacturer,first.specs.Reference||first.name,first.specs.Tolerance])if(x)ref.append(el('div','',x));
 plate.append(drawing(first)||drawing(first,true),ref);intro.append(plate);
 const nav=el('div','tabs'),layout=el('div','shop'),side=el('aside','facets'),area=el('div','area'),tools=el('div','tools'),grid=el('div','shelf'),status=document.querySelector('#component-status');
 const search=el('input'),sort=el('select'),reset=button('Reset',clear),selected=new Map();
 search.type='search';search.placeholder='Search components';search.setAttribute('aria-label',search.placeholder);
 for(const name of ['Relevance','Price ↑','Price ↓','Name A–Z'])sort.add(new Option(name));
 sort.setAttribute('aria-label','Sort components');
 const tiles=button('▦',()=>view(false)),list=button('☰',()=>view(true));
 function view(on){grid.classList.toggle('list',on);tiles.setAttribute('aria-pressed',!on);list.setAttribute('aria-pressed',on)}
 tiles.setAttribute('aria-label','Grid view');list.setAttribute('aria-label','List view');view(false);
 const dialog=el('dialog','wc-drawer'),open=button('Filters',()=>{dialog.append(side);dialog.showModal()}),done=button('Show results',()=>dialog.close());
 dialog.onclose=()=>layout.prepend(side);dialog.append(done);open.className='mobile-filter';
 tools.append(status,open,search,tiles,list,sort);area.append(tools,grid);layout.append(side,area);
 const fields={'Category':p=>names[p.category],'Manufacturer':p=>p.manufacturer,'Capacitance':p=>p.specs.Value||p.specs.Capacitor,'Resistance':p=>p.specs.Resistance||p.specs.Resistor,'Availability':p=>p.stock>0?'In stock only':null};
 for(const k of ['Voltage','Tolerance','Construction','Series','Type','Taper','Shaft','Shaft length','Topology'])fields[k]=p=>p.specs[k]||p.displaySpecifications.find(r=>r.label.toLowerCase()===k.toLowerCase())?.value;
 let guide=null;
 const groups=[];
 side.append(Object.assign(el('div','rule','Filter components'),{}));side.append(reset);
 for(const [key,get] of Object.entries(fields)){
 const opts=[...new Set(rows.map(({p})=>get(p)).filter(Boolean))];if(!opts.length)continue;
 const d=el('details');d.open=groups.length<5||key==='Availability';d.append(el('summary','',key));side.append(d);
 const entries=opts.map(v=>{const l=el('label'),i=el('input'),n=el('span');i.type='checkbox';l.append(i,document.createTextNode(v+' '),n);d.append(l);
 i.onchange=()=>{const a=selected.get(key)||new Set();if(i.checked)a.add(v);else a.delete(v);selected.set(key,a);if(key==='Category'){guide?.reset();guide?.sync()}render()};return {v,i,n,l}});
 groups.push({key,get,d,entries})
 }
 for(const c of cats){
 const b=button('',()=>{selected.clear();search.value='';if(b.getAttribute('aria-pressed')!=='true')selected.set('Category',new Set([names[c]]));guide?.reset();guide?.sync();render()});
 b.dataset.cat=c;const copy=el('div');copy.append(el('strong','',names[c]),el('small','',[...new Set(rows.filter(r=>r.p.category===c).map(r=>r.p.manufacturer).filter(Boolean))].slice(0,3).join(' · ')));
 b.append(drawing({category:c},true),copy,el('span','','→'));nav.append(b)
 }
 for(const {p,card} of rows){
 const body=card.querySelector('.component-card-body'),image=card.querySelector('.component-detail-image');
 if(!image){const target=card.querySelector('h3 a');if(target){const a=link('',target.href);a.className='component-detail-image';a.append(drawing(p)||drawing(p,true));card.prepend(a);card.querySelector(':scope > .component-mark')?.remove()}}
 heading(body.querySelector('h3 a'),p);
 if(image?.querySelector('img'))frame(image,image.querySelector('img'));
 const s=p.specs;body.querySelector('h3').after(el('div','brief',[s.Value||s.Resistance||s.Capacitor,s.Voltage||s.Shaft||s.Resistor,s.Taper||s.Series].filter(Boolean).join(' · ')));
 }
 if(cats.length===1)nav.replaceChildren(link('← All components','/components/'));
 main.classList.add('wc');const sectionHeading=el('h2','velocity-sr','Browse components');main.replaceChildren(intro,nav,sectionHeading,layout,dialog);
 const band=el('div','band');for(const [cat,t,url] of [['potentiometers','Check control fit','/components/potentiometers/'],['capacitors','Compare capacitor values','/components/capacitors/'],['treble-bleeds','Design a treble bleed','/treble-bleed-designer/']]){if(!cats.includes(cat))continue;const a=link(t,url);a.prepend(drawing({category:cat},true));band.append(a)}
 main.append(band);finish(main);
 // Existing photos are retrieved only as their cards approach the viewport. The
 // actual technical illustration remains visible until a valid photo loads.
 if('IntersectionObserver' in window){const photos=createPublicComponentRepository(),byCard=new Map(rows.map(r=>[r.card,r.p])),observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const card=entry.target,p=byCard.get(card);observer.unobserve(card);const host=card.querySelector('.component-detail-image');if(!p?.hasImage||!host||host.querySelector('img'))continue;void (p.preview?Promise.resolve(p.preview):photos.imageFor(p.id)).then(value=>{const source=imageSource(value);if(!source)return;const img=el('img','component-image');img.alt=p.name;img.loading='eager';img.decoding='async';img.addEventListener('load',()=>{host.replaceChildren(img);
 if(p.preview){
  const key=p.preview.split('/').pop().slice(0,8);
  host.dataset.surface=({ '71a778dd':'clear','4ee87f86':'slate','ab767621':'slate' })[key]||'ivory';
 }else frame(host,img);},{once:true});img.src=source;}).catch(()=>{});}}, {rootMargin:'32px'});for(const {p,card} of rows)if(p.hasImage)observer.observe(card);}
 function clear(){selected.clear();search.value='';guide?.reset();guide?.sync();render()}
 function render(){
 const q=search.value.trim().toLowerCase();
 const includes=guide?.filter(search.value)||(p=>[p.name,p.manufacturer,...Object.values(p.specs)].join(' ').toLowerCase().includes(q));
 const match=(p,except)=>includes(p)&&groups.every(({key,get})=>key===except||!selected.get(key)?.size||selected.get(key).has(get(p)));
 const result=rows.filter(x=>match(x.p));
 for(const {key,get,d,entries} of groups){
 for(const {v,i,n,l} of entries){const count=rows.filter(x=>match(x.p,key)&&get(x.p)===v).length;i.checked=!!selected.get(key)?.has(v);n.textContent='('+count+')';l.hidden=!count&&!i.checked&&key!=='Category';i.disabled=!count&&!i.checked}
 d.hidden=entries.every(x=>x.l.hidden)
 }
 const group=selected.get('Category'),current=group?.size===1?[...group][0]:'All components';
 for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',names[b.dataset.cat]===current);
 if(sort.selectedIndex)result.sort(({p:a},{p:b})=>sort.selectedIndex===3?a.name.localeCompare(b.name):(a.price-b.price)*(sort.selectedIndex===1?1:-1));
 guide?.update(result,search.value);
 grid.replaceChildren(...result.map(x=>x.card));
 if(!result.length)grid.append(button('No matches · Clear filters',clear));
 status.textContent=current+' ('+result.length+')';done.textContent='Show results ('+result.length+')';open.textContent='Filters ('+[...selected.values()].reduce((n,a)=>n+a.size,0)+')'
 }
 search.oninput=render;sort.onchange=render;
 function route(){const target=rows.find(x=>x.p.id===location.hash.slice(1)),c=target?.p.category||location.hash.slice(1)||new URLSearchParams(location.search).get('category');selected.clear();if(cats.includes(c)&&cats.length>1)selected.set('Category',new Set([names[c]]));guide?.restore();render();target?.card.scrollIntoView()}
 route();addEventListener('hashchange',route);addEventListener('popstate',route);
 // Optional enhancement. Do not delay the catalogue or start another request for products.
 void import('../components/value-guide.mjs?build=forge2').then(({mountValueGuide})=>{
  if(!main.isConnected)return;
  guide=mountValueGuide({rows,tools,names,cats,selected,render});render();
 }).catch(()=>{guide=null;});
}

export function detail(root,p,category,items=[],money){
 const main=root.closest('main');if(!main)return;
 main.classList.add('wc');
 const get=s=>root.querySelector('.product-'+s),back=get('back'),visual=get('visual'),details=get('details'),info=get('info');
 const crumbs=el('nav','crumbs');crumbs.setAttribute('aria-label','Breadcrumb');back.textContent=category;
 crumbs.append(link('Components','/components/'),' / ',back,' / ',p.name);root.prepend(crumbs);
 heading(info.querySelector('h1'),p);
 relatedCards(root,items,money);
 const stock=get('stock'),price=get('price');price.after(stock);
 const qty=get('quantity'),input=qty.querySelector('input');qty.firstChild.remove();input.setAttribute('aria-label','Quantity');
 for(const sign of [-1,1]){
 const b=button(sign===1?'+':'−',()=>{if(sign===1)input.stepUp();else input.stepDown();input.dispatchEvent(new Event('change',{bubbles:true}))});
 b.disabled=input.disabled;b.setAttribute('aria-label',sign===1?'Increase quantity':'Decrease quantity');if(sign===1)qty.append(b);else qty.prepend(b)
 }
 if(p.specs.Topology||p.specs.Resistance||p.specs.Value){
 const summary=el('p','technical-line',[p.specs.Value||p.specs.Resistance||p.specs.Capacitor,p.specs.Voltage||p.specs.Taper||p.specs.Resistor,p.specs.Shaft||p.specs.Topology].filter(Boolean).join('  ·  '));
 get('identity').append(summary)
 }
 const stamp=el('div','facts');for(const [label,v] of [['Manufacturer',p.manufacturer],['Series',p.specs.Series],['Part reference',p.specs.Reference]])if(v){const cell=el('div');cell.append(el('small','',label),document.createTextNode(v));stamp.append(cell)}
 const sku=[...details.querySelectorAll('dt')].find(n=>n.textContent==='SKU')?.nextElementSibling?.textContent;
 if(sku){const cell=el('div');cell.append(el('small','','SKU'),document.createTextNode(sku));stamp.append(cell)}
 if(stamp.childElementCount)info.append(stamp);
 const img=visual.querySelector('img');
 if(img){
 frame(visual,img);gallery(visual,img,p.gallery);img.fetchPriority='high';
 const zoom=el('dialog','enlarge'),close=button('Close ×',()=>zoom.close());
 zoom.append(close);root.append(zoom);
 const show=button('Enlarge ↗︎',async()=>{
  zoom.querySelector('img')?.remove();
  const selected=img.cloneNode();
  zoom.append(selected);zoom.showModal();
  if(!p.originalPhoto||selected.getAttribute('src')!==p.preview)return;
  const full=await p.originalPhoto();
  if(!full||!zoom.open||!selected.isConnected)return;
  const large=new Image();large.alt=selected.alt;large.src=full;
  try{await large.decode()}catch{return}
  if(zoom.open&&selected.isConnected)selected.replaceWith(large);
 });
 show.className='zoom';visual.append(show);
 if(!p.originalPhoto)img.onerror=()=>show.remove();
 }else visual.replaceChildren(drawing(p)||drawing(p,true));
 visual.append(el('small','figure',img?'FIG. 01   /   '+category:'Reference   /   '+category));
 const desc=get('about'),spec=el('div','spec'),tech=el('div','technical');
 desc.querySelector('h2').textContent='Description';
 const description=desc.querySelector('.product-description');if(description)formatDescription(description,description.textContent);
 for(const item of [...details.querySelectorAll('.product-specifications')])spec.append(item);
 tech.append(desc);
 if(img&&drawing(p)){const panel=el('section');panel.append(el('h2','','Illustration · Fig. 02'),drawing(p));tech.append(panel)}
 if(p.category==='treble-bleeds'){
  const diagram=schematic(p);
  if(diagram){const panel=el('section');panel.append(el('h2','','Circuit schematic'),diagram);tech.append(panel)}
 }
 if(spec.children.length)tech.append(spec);
 details.before(tech);
 if(!get('description')&&p.specs.Topology)desc.append(el('p','',p.specs.Topology));
 if(!main.querySelector('.closing'))finish(main);
 void import('../components/value-guide.mjs?build=forge2').then(({productGuide})=>{
  if(root.isConnected&&info.isConnected)productGuide(root,p);
 }).catch(()=>{});
}
// Only render a selector when the catalogue supplies distinct additional local images.
function gallery(visual,img,images){
 if(!Array.isArray(images)||!img.getAttribute('src'))return;
 const urls=new Set([img.src]);
 for(const src of images){
  if(typeof src!=='string'||!src.startsWith('/'))continue;
  const url=new URL(src,location.origin);
  if(url.origin===location.origin&&/\.(png|jpe?g|webp|avif)$/i.test(url.pathname))urls.add(url.href);
 }
 if(urls.size<2)return;
 const strip=el('div','gallery-switch');
 strip.setAttribute('role','group');strip.setAttribute('aria-label','Product photographs');
 let request=0;
 for(const src of urls){
  const pick=button('',async()=>{
   const id=++request;
   if(img.src===src)return;
   const next=new Image();next.src=src;
   try{await next.decode()}catch{return}
   if(id!==request)return;
   img.src=src;
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    img.animate([{opacity:.5},{opacity:1}],{duration:240});
   for(const b of strip.children)b.setAttribute('aria-pressed',String(b===pick));
  });
  pick.setAttribute('aria-label','Photograph '+(strip.children.length+1));
  pick.setAttribute('aria-pressed',String(src===img.src));
  const thumb=el('img');thumb.alt='';thumb.src=src;pick.append(thumb);strip.append(pick);
 }
 visual.append(strip);
}
