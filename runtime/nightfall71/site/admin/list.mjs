import {categories,priceInput} from './data.mjs?v=115d';
import {actionMenu} from './actions.mjs?build=sentinel77a-c1';
import {entry,sorted,matches,defaults,preferences,fields,labels} from './model.mjs?v=refine1';
import {illustration} from '../collection/physical.mjs';
import {imageSource} from './images.mjs?build=sentinel77a-c1';
const $=s=>document.querySelector(s);
export function node(tag,text,cls){
 const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;
}
export function button(text,fn,label){
 const e=node('button',text);e.type='button';if(label)e.setAttribute('aria-label',label);e.onclick=fn;return e;
}
export function link(text,href){
 const e=node('a',text);e.href=href;e.target='_blank';e.rel='noopener';return e;
}
export const gbp=(p,addon=false)=>p==null?'—':(addon?'+':'')+'£'+priceInput(p);
export const stockURL=id=>'/admin/ironclad/?view=inventory&component='+encodeURIComponent(id);
export function artwork(p,source){
 const image=node('img'),file=illustration(p.category,p.specs||{}),box=node('span',null,'cc-thumb');
 const fallback=()=>{if(file){image.onerror=null;image.src='/collection/art/'+file;image.alt='Technical illustration';box.replaceChildren(image)}
 else box.replaceChildren(node('span',({capacitors:'─││─',resistors:'─▭─',switches:'─╱─',jacks:'◉',potentiometers:'Ω','treble-bleeds':'RC'})[p.category]||'◇'))};
 fallback();if(source){image.alt='Component photograph';image.onerror=fallback;image.src=source;box.replaceChildren(image)}
 return box;
}
function select(label,choices,value,change){
 const s=node('select');s.setAttribute('aria-label',label);
 for(const [v,t] of choices)s.add(new Option(t,v));s.value=value;s.onchange=()=>change(s.value);return s;
}
export function createList({edit,stock,review,toggle,photo}){
 const main=$('#main'),filters=$('.admin-filters'),category=$('#category-filter'),search=$('#search'),count=$('#count');
 main.classList.add('cc');filters.className='cc-filters';
 $('.admin-page-description').textContent='Product information, pricing and catalogue availability.';
 const metrics=node('div',null,'cc-metrics'),tools=node('section',null,'cc-tools'),sort=node('details',null,'cc-sort'),summary=node('summary','Configure sorting'),levels=node('div'),feedback=node('small');
 const head=node('tr');for(const t of ['Component','Manufacturer','Physical','Retail','Kit add-on','Visibility','Actions']){const th=node('th',t);th.scope='col';head.append(th)}
 $('#table-head').replaceChildren(head);$('#table-caption').textContent='Component catalogue';
 const body=$('#table-body'),wrap=body.closest('.admin-table-scroll');
 wrap.removeAttribute('tabindex');wrap.removeAttribute('aria-label');
 filters.before(metrics,tools);tools.append(filters,sort);sort.append(summary,levels,feedback);
 const controls={},settings={},prefix='command.catalogue.sort.v1.';
 let items=[],activeGroup='capacitors',openRows=new Set(),prepared=false;
 for(const cat of Object.keys(categories)){
  let raw;try{raw=JSON.parse(localStorage.getItem(prefix+cat))}catch{}
  settings[cat]=preferences(cat,raw);
 }
 function change(key,choices){
  const s=select(key,choices,'',draw);controls[key]=s;filters.append(s);return s;
 }
 const maker=change('Manufacturer',[['','All manufacturers']]);
 change('Physical stock',[['','All stock'],['in','In stock'],['out','Out of stock']]);
 change('Visibility',[['','All visibility'],['active','Active'],['inactive','Inactive'],['retail','Active · retail'],['kit','Active · kits']]);
 change('Readiness',[['','All readiness'],['ready','Ready'],['review','Needs review']]);
 search.placeholder='Name, SKU, maker or specification';
 for(const [e,name] of [[search,'Search catalogue'],[category,'Category']]){e.setAttribute('aria-label',name);e.closest('label').replaceWith(e)}
 const bar=node('div',null,'cc-bar'),reset=button('Clear filters',()=>{
  for(const s of [category,search,...Object.values(controls)])s.value='';
  feedback.textContent='';configure();draw();search.focus();
 });
 bar.append(count,reset);tools.append(bar);
 search.addEventListener('input',draw);category.addEventListener('change',()=>{feedback.textContent='';configure();draw()});
 function configure(focus){
  const cat=category.value||activeGroup,prefs=settings[cat],rules=prefs.rules;
  const save=(target=focus)=>{
   try{localStorage.setItem(prefix+cat,JSON.stringify(settings[cat]));feedback.textContent='Saved in this browser for '+categories[cat]+'.'}
   catch{feedback.textContent='Browser storage unavailable. Sorting applies to this page only.'}
   configure(target);draw();
  };
  levels.replaceChildren();const box=node('div',null,'cc-sort-head');
  if(!category.value){
   box.append(node('small','Grouped by manufacturer and category. Configure each category here.'),
    select('Sorting category',Object.entries(categories),cat,v=>{activeGroup=v;feedback.textContent='';configure('Sorting category')}));
  }else{
   const group=node('label'),check=node('input');check.type='checkbox';check.checked=prefs.group;check.setAttribute('aria-label','Group by manufacturer');
   check.onchange=()=>{prefs.group=check.checked;save('Group by manufacturer')};
   group.append(check,' Group by manufacturer');box.append(group);
   if(prefs.group)box.append(node('small','Manufacturer takes priority while grouping is on.'));
  }
  levels.append(box);
  rules.forEach(([key,dir],i)=>{
   const row=node('div',null,'cc-level'),n=i+1;
   row.append(node('small',String(n).padStart(2,'0')),
    select('Field '+n,fields(cat).map(k=>[k,labels[k]]),key,v=>{
     const other=rules.find(r=>r[0]===v);if(other)other[0]=key;rules[i][0]=v;save('Field '+n);
    }),select('Direction '+n,[[1,'Ascending'],[-1,'Descending']],dir,v=>{rules[i][1]=Number(v);save('Direction '+n)}));
   for(const [d,s,title] of [[-1,'↑','Move up '],[1,'↓','Move down '],[0,'Remove','Remove level ']]){
    const b=button(s,()=>{
     if(d)[rules[i],rules[i+d]]=[rules[i+d],rules[i]];else rules.splice(i,1);
     save('Field '+Math.min(rules.length,n+d));
    },title+n);b.disabled=d?!rules[i+d]:rules.length===1;row.append(b);
   }
   levels.append(row);
  });
  const next=fields(cat).find(key=>!rules.some(r=>r[0]===key)),add=button('+ Sorting level',()=>{rules.push([next,1]);save('Field '+rules.length)});
  add.disabled=!next;
  const foot=node('div',null,'cc-sort-head');foot.append(add,button('Restore defaults',()=>{settings[cat]=defaults(cat);save('Field 1')}));levels.append(foot);
  if(focus)levels.querySelector('[aria-label="'+focus+'"]')?.focus();
 }
 configure();
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const item of entries)if(item.isIntersecting&&item.target.isConnected){
   observer.unobserve(item.target);const img=item.target;
   photo(img.dataset.id).then(src=>{if(src&&img.isConnected)img.replaceWith(artwork(img.record,src))}).catch(()=>{img.title='Photo unavailable. Open Media to retry.'});
  }
 },{rootMargin:'160px'}):null;
 function draw(){
  if(!prepared)return;
  const cat=category.value,group=!cat||settings[cat]?.group,f={category:cat,q:search.value,maker:maker.value,stock:controls['Physical stock'].value,visibility:controls.Visibility.value,readiness:controls.Readiness.value};
  const rows=sorted(items.filter(r=>matches(r,f)),cat,settings);
  const total=rows.length,active=rows.filter(x=>x.p.active).length;
  metrics.replaceChildren();
  for(const [label,value] of [['Components',total],['Active',active],['Inactive',total-active],['Needs review',rows.filter(r=>r.issues.length).length]]){
   const m=node('div');m.append(node('small',label),node('strong',value));metrics.append(m);
  }
  count.textContent=total+' of '+items.length;
  reset.hidden=!Object.values(f).some(Boolean);
  const empty=$('#empty');empty.hidden=!!total;
  empty.textContent=items.length?'No matching components. Clear filters or change the search.':'No components yet. Add a component to begin.';
  wrap.hidden=!total;
  observer?.disconnect();body.replaceChildren();
  let last;
  for(const row of rows){
   const {p,values:v,makerId,issues,facts,brief}=row;
   const key=JSON.stringify([makerId,p.category]);
   if(group&&key!==last){
    const header=node('tr',null,'cc-group'),title=node('th',v.maker||'Manufacturer unspecified');
    title.colSpan=7;title.append(node('span',' / '+v.category));header.append(title);body.append(header);last=key;
   }
   const tr=node('tr',null,'cc-item'),identity=node('td'),details=node('details'),s=node('summary'),name=node('span',null,'cc-name'),img=artwork(p,imageSource(p.image));
   img.dataset.id=p.id;img.record=p;observer?.observe(img);tr.dataset.id=p.id;
   name.append(node('strong',p.name),node('code',p.sku));s.append(img,name);s.setAttribute('aria-label','Specifications for '+p.name+' · '+p.sku);s.title=p.name+' · '+p.sku+' · '+(brief||'Technical specifications');details.append(s);identity.append(details);
   const more=node('tr',null,'cc-facts'),panel=node('td'),dl=node('dl');
   panel.colSpan=7;more.append(panel);panel.append(dl);
   more.id='cc-details-'+body.children.length;
   s.setAttribute('aria-controls',more.id);
   const expand=()=>{
    more.hidden=!details.open;s.setAttribute('aria-expanded',String(details.open));
    if(details.open){openRows.add(p.id);if(!dl.children.length){
     for(const [k,v] of [['Category',vCategory(p)],...facts,['Readiness',issues.join(' · ')||'Ready']]){
      const pair=node('div');pair.append(node('dt',k),node('dd',v));dl.append(pair);
     }
    }}else openRows.delete(p.id);
   };
   details.open=openRows.has(p.id);expand();details.ontoggle=()=>{if(details.isConnected)expand()};
   const manufacturer=node('td',v.maker||'—');manufacturer.title=brief;
   const qty=node('td',String(p.stock)+(p.stockUnit!=='item'?' '+p.stockUnit:''),p.stock?'cc-good':'cc-warn');
   const status=node('td'),state=button(p.active?'Active':'Inactive',async()=>{
    state.disabled=true;try{await toggle(p)}finally{state.disabled=false}
   },(p.active?'Deactivate ':'Activate ')+p.name);state.className=p.active?'cc-on':'cc-off';state.setAttribute('aria-pressed',String(p.active));status.append(state);
   const actions=node('td'),actionRow=node('div',null,'cc-actions'),menu=actionMenu(document);
   const summary=menu.element.querySelector('summary');summary.setAttribute('aria-label','More actions for '+p.name);
   menu.element.ontoggle=()=>{if(!menu.element.open)return;for(const other of body.querySelectorAll('.admin-action-menu[open]'))if(other!==menu.element)other.open=false;
    menu.element.classList.toggle('cc-up',summary.getBoundingClientRect().bottom>innerHeight-185)};
   menu.body.append(button('Digital assets',()=>edit(p.id,5)),link('Bundles & packs ↗','/admin/bundles/?component='+encodeURIComponent(p.id)));
   const remove=button('Delete',()=>review(p),'Delete '+p.name);
   remove.className='cc-delete';
   actionRow.append(button('Edit',()=>edit(p.id),'Edit '+p.name),button('Stock',()=>stock(p.id),'Stock for '+p.name),menu.element,remove);
   actions.append(actionRow);
   tr.append(identity,manufacturer,qty,node('td',gbp(p.salePrice)),node('td',gbp(p.kitPrice,true)),status,actions);
   [...tr.cells].forEach((c,i)=>{c.dataset.label=head.cells[i].textContent});
   body.append(tr,more);
  }
 }
 function vCategory(p){return categories[p.category]||p.category}
 document.addEventListener('click',e=>{for(const menu of body.querySelectorAll('.admin-action-menu[open]'))if(!menu.contains(e.target))menu.open=false});
 return (records,options)=>{
  prepared=true;items=records.map(p=>entry(p,options));
  const previous=maker.value,selected=maker.selectedOptions[0];
  maker.replaceChildren(new Option('All manufacturers',''));
  const makers=new Map(items.map(x=>[x.makerId||'~',x.values.maker||'Unspecified']));
  for(const [id,label] of [...makers].sort((a,b)=>a[1].localeCompare(b[1],'en-GB',{numeric:true})))maker.add(new Option(label,id));
  if(previous){
   // Keep the scope explicit even when the final matching record disappeared.
   if(!makers.has(previous)){
    const label=selected?.dataset.original||selected?.textContent||'Manufacturer';
    const missing=new Option(label+' (unavailable)',previous);
    missing.dataset.original=label;maker.add(missing);
   }
   maker.value=previous;
  }
  draw();
 };
}
