const el=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
function button(t,fn){const b=el('button','',t);b.type='button';b.onclick=fn;return b}
function link(t,url){const a=el('a','',t);a.href=url;return a}
const shape={
 capacitors:'M32 43 Q32 29 47 29 H173 Q188 29 188 43 V83 Q188 97 173 97 H47 Q32 97 32 83 Z M42 94 V139 M178 94 V139 M34 83 Q42 92 56 92 H166 Q182 92 186 83 M45 36 H170',
 potentiometers:'M95 40 V10 H125 V40 M110 10 V30 M88 40 H132 V59 H88 Z M88 46 H132 M88 52 H132 M58 59 H162 V108 H58 Z M58 98 H162 M72 108 V134 H85 V108 M104 108 V134 H116 V108 M135 108 V134 H148 V108',
 'treble-bleeds':'M12 75 H45 V36 H102 M102 17 V55 M118 17 V55 M118 36 H175 V75 H208 M45 75 V110 H74 L80 98 92 122 104 98 116 122 128 98 140 122 146 110 H175 V75'
};
function drawing(p,small=false){
 const s=p.specs||{},c=p.category,bleed=c==='treble-bleeds',parallel=s.Topology==='Capacitor + resistor in parallel';
 let path=shape[c]||'M40 25 H180 V125 H40 Z M60 48 H160 M60 75 H160 M60 102 H120';
 if(bleed&&!small){
 if(!parallel&&s.Topology!=='Capacitor only')return null;
 if(!parallel)path='M12 75 H102 M102 52 V98 M118 52 V98 M118 75 H208';
 }
 const fig=el('div','drawing');
 fig.innerHTML='<svg viewBox="0 0 220 150" aria-hidden="true"><path stroke="currentColor" stroke-width="'+(small?5:1.6)+'" fill="none" d="'+path+'"/></svg>';
 if(!small){
 const label=bleed?[s.Capacitor,s.Resistor].filter(Boolean).join(' · '):[s.Series,s.Value||s.Resistance,s.Voltage].filter(Boolean).join(' · ');
 fig.append(el('span','',label),el('small','',bleed?s.Topology:'Illustration · not to scale'));
 }
 return fig
}
function finish(main){
 const end=el('section','closing');end.append(el('strong','','Specifications first. Claims second.'),link('Luthier Hub ↗','/luthier-hub/'),link('Ask the workshop →','/contact/'));main.append(end);
 const mq=matchMedia('(min-width: 900px) and (prefers-reduced-motion: no-preference)');
 let frame=0;
 function move(){frame=0;main.style.setProperty('--drift',mq.matches?Math.min(scrollY*.045,12)+'px':'0px')}
 function schedule(){if(!frame)frame=requestAnimationFrame(move)}
 function setup(){removeEventListener('scroll',schedule);if(mq.matches)addEventListener('scroll',schedule,{passive:true});move()}
 mq.addEventListener('change',setup);setup()
}
export function collection(products,names){
 const main=document.querySelector('main.components-main');if(!main)return;
 const rows=products.map(p=>({p,card:document.getElementById(p.id)})).filter(x=>x.card?.matches('article'));
 if(!rows.length)return;
 rows.sort((a,b)=>Number(!!b.p.image)-Number(!!a.p.image));
 const cats=[...new Set(rows.map(x=>x.p.category))].sort((a,b)=>Object.keys(shape).indexOf(a)-Object.keys(shape).indexOf(b));
 const first=rows.find(x=>x.p.specs?.Series==='715P'&&x.p.image)?.p||rows[0].p;
 
 const intro=el('div','intro');
 intro.innerHTML='<div><div class="rule">Guitar electronics</div><h1>Components</h1><em>Precision parts for articulate, musical instruments.</em><p>Compare values, check dimensions and choose the parts that fit your guitar and wiring.</p></div>';
 if(cats.length===1)intro.querySelector('h1').textContent=names[cats[0]];
 const plate=el('div','plate'),ref=el('div','ref');
 for(const x of ['Workshop reference','Fig. 01',first.manufacturer,first.specs.Reference||first.name,first.specs.Tolerance])if(x)ref.append(el('div','',x));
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
 const groups=[];
 side.append(Object.assign(el('div','rule','Filter components'),{}));side.append(reset);
 for(const [key,get] of Object.entries(fields)){
 const opts=[...new Set(rows.map(({p})=>get(p)).filter(Boolean))];if(!opts.length)continue;
 const d=el('details');d.open=groups.length<5||key==='Availability';d.append(el('summary','',key));side.append(d);
 const entries=opts.map(v=>{const l=el('label'),i=el('input'),n=el('span');i.type='checkbox';l.append(i,document.createTextNode(v+' '),n);d.append(l);
 i.onchange=()=>{const a=selected.get(key)||new Set();if(i.checked)a.add(v);else a.delete(v);selected.set(key,a);render()};return {v,i,n,l}});
 groups.push({key,get,d,entries})
 }
 for(const c of cats){
 const b=button('',()=>{selected.clear();search.value='';if(b.getAttribute('aria-pressed')!=='true')selected.set('Category',new Set([names[c]]));render()});
 b.dataset.cat=c;const copy=el('div');copy.append(el('strong','',names[c]),el('small','',[...new Set(rows.filter(r=>r.p.category===c).map(r=>r.p.manufacturer).filter(Boolean))].slice(0,3).join(' · ')));
 b.append(drawing({category:c},true),copy,el('span','','→'));nav.append(b)
 }
 for(const {p,card} of rows){
 const body=card.querySelector('.component-card-body'),image=card.querySelector('.component-detail-image');
 if(!image){const target=card.querySelector('h3 a');if(target){const a=link('',target.href);a.className='component-detail-image';a.append(drawing(p)||drawing(p,true));card.prepend(a);card.querySelector(':scope > .component-mark')?.remove()}}
 if(image?.querySelector('img'))image.querySelector('img').decoding='async';
 const s=p.specs;body.querySelector('h3').after(el('div','brief',[s.Value||s.Resistance||s.Capacitor,s.Voltage||s.Shaft||s.Resistor,s.Taper||s.Series].filter(Boolean).join(' · ')));
 }
 if(cats.length===1)nav.replaceChildren(link('← All components','/components/'));
 main.classList.add('wc');main.replaceChildren(intro,nav,layout,dialog);
 const band=el('div','band');for(const [cat,t,url] of [['potentiometers','Check control fit','/components/potentiometers/'],['capacitors','Compare capacitor values','/components/capacitors/'],['treble-bleeds','Design a treble bleed','/treble-bleed-designer/']]){if(!cats.includes(cat))continue;const a=link(t,url);a.prepend(drawing({category:cat},true));band.append(a)}
 main.append(band);finish(main);
 function clear(){selected.clear();search.value='';render()}
 function render(){
 const q=search.value.trim().toLowerCase();
 const match=(p,except)=>[p.name,p.manufacturer,...Object.values(p.specs)].join(' ').toLowerCase().includes(q)&&groups.every(({key,get})=>key===except||!selected.get(key)?.size||selected.get(key).has(get(p)));
 const result=rows.filter(x=>match(x.p));
 for(const {key,get,d,entries} of groups){
 for(const {v,i,n,l} of entries){const count=rows.filter(x=>match(x.p,key)&&get(x.p)===v).length;i.checked=!!selected.get(key)?.has(v);n.textContent='('+count+')';l.hidden=!count&&!i.checked&&key!=='Category';i.disabled=!count&&!i.checked}
 d.hidden=entries.every(x=>x.l.hidden)
 }
 const group=selected.get('Category'),current=group?.size===1?[...group][0]:'All components';
 for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',names[b.dataset.cat]===current);
 if(sort.selectedIndex)result.sort(({p:a},{p:b})=>sort.selectedIndex===3?a.name.localeCompare(b.name):(a.price-b.price)*(sort.selectedIndex===1?1:-1));
 grid.replaceChildren(...result.map(x=>x.card));
 if(!result.length)grid.append(button('No matches · Clear filters',clear));
 status.textContent=current+' ('+result.length+')';done.textContent='Show results ('+result.length+')';open.textContent='Filters ('+[...selected.values()].reduce((n,a)=>n+a.size,0)+')'
 }
 search.oninput=render;sort.onchange=render;
 function route(){const target=rows.find(x=>x.p.id===location.hash.slice(1)),c=target?.p.category||location.hash.slice(1)||new URLSearchParams(location.search).get('category');selected.clear();if(cats.includes(c)&&cats.length>1)selected.set('Category',new Set([names[c]]));render();target?.card.scrollIntoView()}
 route();addEventListener('hashchange',route);addEventListener('popstate',route)
}

export function detail(root,p,category){
 const main=root.closest('main');if(!main)return;
 main.classList.add('wc');
 const get=s=>root.querySelector('.product-'+s),back=get('back'),visual=get('visual'),details=get('details'),info=get('info');
 const crumbs=el('nav','crumbs');crumbs.setAttribute('aria-label','Breadcrumb');back.textContent=category;
 crumbs.append(link('Components','/components/'),' / ',back,' / ',p.name);root.prepend(crumbs);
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
 if(stamp.childElementCount)info.append(stamp);
 const img=visual.querySelector('img');
 if(img){
 img.fetchPriority='high';
 const zoom=el('dialog','enlarge'),close=button('Close ×',()=>zoom.close());
 zoom.append(close);root.append(zoom);
 const show=button('Enlarge ↗',()=>{zoom.querySelector('img')?.remove();zoom.append(img.cloneNode());zoom.showModal()});show.className='zoom';visual.append(show);img.onerror=()=>show.remove()
 }else visual.replaceChildren(drawing(p)||drawing(p,true));
 visual.append(el('small','figure',img?'FIG. 01   /   '+category:'Reference   /   '+category));
 const desc=get('about'),spec=el('div','spec'),tech=el('div','technical');
 desc.querySelector('h2').textContent='Description';
 for(const item of [...details.querySelectorAll('.product-specifications')])spec.append(item);
 tech.append(desc);
 if(img&&p.category==='treble-bleeds'&&drawing(p)){const circuit=el('section');circuit.append(el('h2','','Circuit'),drawing(p));tech.append(circuit)}
 if(spec.children.length)tech.append(spec);
 details.before(tech);
 if(!get('description')&&p.specs.Topology)desc.append(el('p','',p.specs.Topology));
 if(!main.querySelector('.closing'))finish(main)
}
