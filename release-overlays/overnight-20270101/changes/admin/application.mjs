import {bindAdminDialogs} from './interaction.mjs?build=sentinel77a-c1';
import {prepareCatalogue} from './catalogue-presentation.mjs?build=sentinel77a-c1';
import {prepareSalesContent} from './sales-content-presentation.mjs?build=sentinel77a-c1';
// One authenticated shell over the existing business controllers and repositories.
export const adminRoutes=[
 ['overview','Overview','/admin/overview/','Workspace'],
 ['sovereign','SOVEREIGN','/admin/sovereign/','Workspace'],
 ['marketplace','MARKETPLACE','/admin/marketplace/','Sales'],['orders','Orders & fulfilment','/admin/orders/','Sales'],['external','Marketplace order','/admin/orders/?new=external','Sales'],['aftercare','Customer aftercare','/admin/orders/?view=aftercare','Sales'],['attempts','Checkout attempts','/admin/orders/?view=attempts','Sales'],
 ['ironclad','IRONCLAD: Stock & purchasing','/admin/ironclad/','Stock & purchasing'],['artificer','ARTIFICER: Measurement & QC','/admin/artificer/','Stock & purchasing'],['landed-cost','Landed cost calculator','/admin/ironclad/calculator/','Stock & purchasing'],['quartermaster','QUARTERMASTER: Workshop & fulfilment','/admin/quartermaster/','Stock & purchasing'],['dominion','Stock & packing status','/admin/dominion/','Stock & purchasing'],
 ['inventory','Components & catalogue stock','/admin/?view=inventory','Catalogue'],['bundles','Bundles & multipacks','/admin/bundles/','Catalogue'],['assemblies','Products & assemblies','/admin/?view=assemblies','Catalogue'],['kits','Wiring kits','/admin/wiring-kit-master/','Catalogue'],['catalogue','Catalogue settings','/admin/catalogue-settings/','Catalogue'],
 ['vault','Specimen Vault','/admin/specimen-vault/','Instruments'],['forge','Signal Forge ↗','/circuit-forge/','Instruments'],
 ['workshop','Workshop operations','/admin/workshop/','THE WORKSHOP'],
 ['conjure','Conjure website editor','/admin/conjure/','Website'],['articles','Articles & revisions','/admin/hub-cms/','Website'],['media','Media library','/admin/hub-media/','Website'],['news','News','/admin/site-operations/#news','Website'],['announcements','Announcements','/admin/site-operations/#announcements','Website'],['herald','HERALD · Growth','/admin/herald/','Website'],
 ['omniscience','OMNISCIENCE: Business financials','/admin/omniscience/','Finance'],
 ['delivery','Delivery & postage','/admin/delivery/','Operations'],['operations','Site operations','/admin/site-operations/','Operations'],['destinations','Commercial / eBay','/admin/site-operations/#commercial-destinations','Operations'],['offers','Offers & bundles','/admin/site-operations/#commerce-offers','Operations'],
 ['newsletters','Newsletters','/admin/newsletters/','Communications'], ['templates','Communications','/admin/email-templates/','Communications'],['email','Email preview','/admin/email-preview/','Communications'],
 ['maintenance','Settings & exports','/admin/?view=maintenance','System'],
].map(([id,label,href,group])=>({id,label,href,group}));
export const workspaceDescriptions={sovereign:'Supplier, traceability and support planning.',herald:'Sales, discovery and campaign planning.',workshop:'Manage instrument servicing, enquiries, quotations, job cards and service pricing.',inventory:'Edit components, catalogue prices and product details. Stock quantities use the same physical inventory as IRONCLAD.',ironclad:'Manage physical stock, suppliers, procurement, acquisition batches, measurements and stocktakes in one place.',
 quartermaster:'Manage packaging inventory, purchasing, suppliers and the packing queue.',
 dominion:'View UNITY reservations and QUARTERMASTER packing status. Read only.','landed-cost':'Estimate purchase and landed costs without posting a purchase or changing stock.',overview:'Current operational priorities across your workshop.',assemblies:'Product assemblies and wiring kit definitions.',kits:'Plan components, costs and production without reserving stock.',catalogue:'Manage catalogue labels and reusable options.',orders:'Manage orders, fulfilment and commercial dates. Open an order for ECLIPSE financials, or use the Fulfilment Cost Library from Orders.',omniscience:'Review business-level contribution, cash outlays and reconciled sales. Order-level BLACK LEDGER and ECLIPSE remain in Orders.',external:'Record an external marketplace order using the existing order workflow.',aftercare:'Customer follow-up and delivery support.',attempts:'Review existing checkout attempts.',conjure:'Edit supported website content. Drafts and publication keep their existing safeguards.',articles:'Structured articles, SEO and revisions. Use Conjure for visual editing.',media:'Approved assets and private article references.',news:'Draft, schedule and publish News.',announcements:'Review the shared announcement and its priority rules.',operations:'Ordering availability and schedules. Existing orders continue.',destinations:'Verified commercial destinations and marketplace links.',offers:'Draft quantity offers and component bundles. Preview only; storefront and checkout prices stay unchanged.',forge:'Open the existing Signal Forge specialist workbench.',maintenance:'Private migration exports and occasional maintenance.',templates:'Edit, preview and publish versioned customer email wording.',email:'Preview transactional templates without sending an email.'};
export function workspaceFor(location){const p=location.pathname.replace(/\/index\.html$/,'/'),q=new URLSearchParams(location.search);if(p.startsWith('/admin/herald/'))return 'herald';if(p.startsWith('/admin/bundles/'))return 'bundles';if(p.startsWith('/admin/marketplace/'))return 'marketplace';if(p.startsWith('/specimen-vault/')||p.startsWith('/admin/specimen-vault/'))return 'vault';if(p.startsWith('/admin/workshop/'))return 'workshop';if(p==='/admin/'||p==='/admin/index.html'||p.startsWith('/admin/command/'))return q.get('view')==='assemblies'?'assemblies':q.get('view')==='maintenance'?'maintenance':'inventory';if(p.startsWith('/admin/quartermaster/'))return 'quartermaster';if(p.startsWith('/admin/orders/'))return q.get('new')==='external'?'external':q.get('view')==='aftercare'?'aftercare':q.get('view')==='attempts'?'attempts':'orders';if(p.startsWith('/admin/site-operations/'))return {'#news':'news','#announcements':'announcements','#commercial-destinations':'destinations','#commerce-offers':'offers'}[location.hash]||'operations';return adminRoutes.find(r=>new URL(r.href,'https://site.test').pathname===p)?.id||'overview';}
export function uiNode(d,tag,text,className){const n=d.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
export function statusBadge(d,text,tone='neutral'){const n=uiNode(d,'span',text,'admin-badge');n.dataset.tone=tone;return n;}
const shells=new WeakMap();
export function mountAdminSkin(d){
 d.body.dataset.commandSkin='nocturne';
 if(!d.querySelector('link[data-admin-styles]')){const css=d.createElement('link');css.rel='stylesheet';const url=new URL('./application.css?build=sentinel77a-c1',import.meta.url);url.search=new URL(import.meta.url).search;css.href=url.href;css.dataset.adminStyles='command';d.head.append(css);}
}
export function concealAdminShell(d){shells.get(d)?.close(false);for(const dialog of d.querySelectorAll('dialog[open]'))dialog.close();d.dispatchEvent(new d.defaultView.Event('admin:conceal'));}
const icons={Workspace:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',Catalogue:'M4 5h16v15H4z M8 2v6 M16 2v6 M4 11h16',Sales:'M4 4h16v16H4z M8 9h8 M8 13h6 M8 17h4',Website:'M3 4h18v16H3z M3 9h18 M8 9v11',Operations:'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',Instruments:'M4 18l10-10 2 2L6 20z M14 8l4-5 3 3-5 4',Communications:'M3 5h18v14H3z M3 5l9 8 9-8',System:'M5 5h14v14H5z M9 9h6v6H9z'};
function icon(d,group){const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.classList.add('admin-nav-icon');const path=d.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[group]||icons.Workspace);svg.append(path);return svg;}
const routeHints={marketplace:'ebay nexus reconciliation privacy',overview:'sales dashboard payments',ironclad:'inventory procurement purchase orders',quartermaster:'dispatch packaging shipping',conjure:'site builder editor layers',orders:'packing dispatch orders',artificer:'quality control readings'};
export function matchesWorkspace(query,id,label,group){
 const normal=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const words=normal([label,group,id,routeHints[id]||''].join(' '));
 return normal(query).split(' ').every(word=>words.includes(word));
}
// Persist only IDs from the available navigation. Destinations always come from the shell.
export function workspacePins(raw,available){
 let value;
 try{value=JSON.parse(raw)}catch{return []}
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter(id=>typeof id==='string'&&available.has(id)))];
}

function pinManager(d,nav,links,groups,query){
 const key='apparition.command.pins.v1';
 const routeById=new Map(adminRoutes.map(r=>[r.id,r]));
 const byId=new Map(links.map(a=>[a.dataset.workspace,a]));
 const original=[...nav.children],heading=uiNode(d,'h2','Pinned','admin-nav-group');
 const toggle=uiNode(d,'button','Pin workspaces','admin-pin-toggle'),editor=uiNode(d,'div',undefined,'admin-pin-editor');
 editor.id='admin-pin-list';editor.hidden=true;
 toggle.type='button';toggle.setAttribute('aria-controls',editor.id);toggle.setAttribute('aria-expanded','false');
 const info=uiNode(d,'p',undefined,'admin-pin-info'),status=uiNode(d,'span');
 info.append(uiNode(d,'span','Select workspaces in the order you want them to appear.'),status);
 status.setAttribute('role','status');editor.append(info);
 let pins=[],local=true,order=links;
 const read=()=>{
  try{pins=workspacePins(d.defaultView.localStorage.getItem(key),byId);local=true}catch{local=false}
 };
 read();
 const choices=links.map(link=>{
  const id=link.dataset.workspace,r=routeById.get(id);
  const button=uiNode(d,'button',undefined,'admin-pin-choice');
  button.type='button';button.dataset.pinWorkspace=id;
  const badge=uiNode(d,'span');badge.setAttribute('aria-hidden','true');
  button.append(badge,uiNode(d,'span',r.label));
  button.addEventListener('click',()=>{
   if(local)read();
   const remove=pins.includes(id);
   pins=remove?pins.filter(k=>k!==id):[...pins,id];
   try{d.defaultView.localStorage.setItem(key,JSON.stringify(pins));local=true}catch{local=false}
   paint();
   button.scrollIntoView?.({block:'nearest'});
  });
  editor.append(button);return button;
 });
 const done=uiNode(d,'button','Done pinning','admin-pin-toggle');
 done.type='button';done.addEventListener('click',()=>manage(false));editor.append(done);
 const paint=(notice='')=>{
  status.textContent=notice+pins.length+' pinned · '+(local?'On this browser':'This page only');
  choices.forEach(button=>{
   const i=pins.indexOf(button.dataset.pinWorkspace);
   button.setAttribute('aria-pressed',String(i>=0));
   button.firstElementChild.textContent=i===-1?'+':String(i+1);
  });
 };
 const arrange=()=>{
  // Move the existing anchors so unsaved-work guards, current page and route hooks survive.
  const saved=pins.map(id=>byId.get(id));
  const active=d.activeElement;
  nav.replaceChildren(...(saved.length?[heading,...saved]:[]),...original.filter(node=>!saved.includes(node)));
  order=[...nav.querySelectorAll('a[data-workspace]')];
  if(order.includes(active))active.focus({preventScroll:true});
 };
 const applyFilter=()=>{
  choices.forEach((button,i)=>{button.hidden=links[i].hidden});
  heading.hidden=!pins.some(id=>!byId.get(id).hidden);
  for(const group of groups)group.hidden=!links.some(a=>!a.hidden&&!pins.includes(a.dataset.workspace)&&routeById.get(a.dataset.workspace).group===group.textContent);
 };
 function manage(open,focus=true){
  nav.hidden=open;editor.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));
  toggle.textContent=open?'Done pinning':'Pin workspaces';
  if(open)paint();else arrange();
  applyFilter();
  if(focus){(open?query:toggle).focus();if(open)query.select()}
 }
 toggle.addEventListener('click',()=>manage(editor.hidden));
 editor.addEventListener('command:reset',()=>{if(!editor.hidden)manage(false,false)});
 d.defaultView.addEventListener('storage',e=>{
  if(e.key!==key&&e.key!==null)return;
  if(!local)return;
  read();if(editor.hidden)arrange();else paint('Pins updated. ');
  applyFilter();
 });
 if(pins.length)arrange();
 applyFilter();
 return {toggle,editor,applyFilter,visible:()=> (editor.hidden?order:choices).filter(a=>!a.hidden),
  finish(focus){if(!editor.hidden)manage(false,focus)}};
}

export function mountAdminShell(d,signOut){
 const main=d.querySelector('main:not(.admin-access-gate)');if(!main)return null;mountAdminSkin(d);
 const existing=shells.get(d);if(existing){d.querySelector('[data-admin-session] .admin-lock')?.remove();d.querySelector('[data-admin-session]').append(signOut);existing.close(false);return existing.top;}
 const conjure=d.body.hasAttribute('data-conjure-app');d.body.dataset.adminApp='command';d.body.dataset.adminWorkspace=workspaceFor(d.location);main.classList.add('admin-main');if(!main.id)main.id='main';
 d.querySelectorAll('body > .site-header,body > #mobile-nav,body > footer,.admin-workspaces,.admin-navigation,nav.admin-tabs').forEach(n=>n.remove());
 const exit=a=>{if(conjure)a.dataset.conjureExit='';return a;};
 const top=uiNode(d,'header',undefined,'admin-app-topbar');top.dataset.adminTopbar='true';
 const toggle=uiNode(d,'button',undefined,'admin-icon-button');toggle.type='button';toggle.append(uiNode(d,'span','☰','admin-menu-glyph'),uiNode(d,'span','Menu','admin-menu-label'));toggle.setAttribute('aria-label','Open workspace navigation');toggle.setAttribute('aria-controls','admin-sidebar');toggle.setAttribute('aria-expanded','false');toggle.dataset.adminMenu='true';
 const brand=exit(uiNode(d,'a',undefined,'admin-app-brand'));brand.href='/admin/';const mark=uiNode(d,'span','AI','admin-brand-mark');mark.setAttribute('aria-hidden','true');const word=uiNode(d,'span',undefined,'admin-brand-word');word.append(uiNode(d,'strong','COMMAND'),uiNode(d,'small','APPARITION INSTRUMENTS'));brand.append(mark,word);
 const session=uiNode(d,'div',undefined,'admin-app-session');session.dataset.adminSession='true';const account=uiNode(d,'a','Account');account.href='/account/';account.target='_blank';account.rel='noopener';session.append(account,signOut);top.append(toggle,brand,session);
 const sidebar=uiNode(d,'aside',undefined,'admin-app-sidebar');sidebar.id='admin-sidebar';sidebar.setAttribute('aria-label','Workspace navigation');const nav=uiNode(d,'nav');nav.setAttribute('aria-label','Admin workspaces');let group=null;
 for(const r of adminRoutes){if(['landed-cost','external','omniscience','dominion','email'].includes(r.id))continue;if(r.group!==group){group=r.group;nav.append(uiNode(d,'h2',group,'admin-nav-group'));}const link=exit(uiNode(d,'a',undefined,'admin-nav-item'));link.href=r.href;link.dataset.workspace=r.id;link.append(icon(d,r.group),uiNode(d,'span',r.label));if(['inventory','assemblies','orders','kits'].includes(r.id))link.dataset.adminDestination=r.id==='kits'?'master':r.id;if(r.id==='conjure')link.classList.add('admin-conjure-entry');nav.append(link);}
 const finder=uiNode(d,'div',undefined,'admin-finder'),query=uiNode(d,'input'),clear=uiNode(d,'button','×'),count=uiNode(d,'span');
 query.type='search';query.setAttribute('aria-keyshortcuts','Control+k Meta+k');query.title='Find a workspace · Ctrl or ⌘ K';query.autocomplete='off';query.spellcheck=false;query.placeholder='Find a workspace';query.setAttribute('aria-label','Find a workspace');
 clear.type='button';clear.hidden=true;clear.setAttribute('aria-label','Clear workspace search');
 count.setAttribute('role','status');finder.append(query,clear,count);
 const groups=[...nav.querySelectorAll('h2')],links=[...nav.querySelectorAll('a[data-workspace]')];
 const pins=pinManager(d,nav,links,groups,query);
 const filter=()=>{
  const text=query.value.trim();let total=0;
  for(const a of links){
   const id=a.dataset.workspace,r=adminRoutes.find(r=>r.id===id);
   a.hidden=!!text&&!matchesWorkspace(text,id,r.label,r.group);
   if(!a.hidden)total++;
  }
  pins.applyFilter();
  clear.hidden=!query.value;
  count.textContent=!text?'':total?total+(total===1?' workspace':' workspaces'):'No matching workspaces';
 };
 const reset=()=>{query.value='';filter()};
 query.addEventListener('input',filter);
 clear.addEventListener('click',()=>{reset();query.focus()});
 finder.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'&&query.value){e.stopPropagation();e.preventDefault();reset();query.focus()}
  if(e.target!==query)return;
  const first=pins.visible()[0];
  if(first&&e.key==='ArrowDown'){e.preventDefault();first.focus()}
  if(first&&/[a-z0-9]/i.test(query.value)&&e.key==='Enter'&&!e.repeat){e.preventDefault();first.click()}
 });
 sidebar.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.isComposing&&(query.value||!pins.editor.hidden)){
   e.preventDefault();e.stopPropagation();
   if(query.value){reset();query.focus()}else pins.finish(true);
   return;
  }
  if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const visible=pins.visible(),i=visible.indexOf(e.target);if(i<0)return;
  e.preventDefault();
  const next=e.key==='Home'?visible[0]:e.key==='End'?visible.at(-1):visible[i+(e.key==='ArrowUp'?-1:1)];
  (next||query).focus();
 });
 const foot=uiNode(d,'div',undefined,'admin-sidebar-foot'),website=exit(uiNode(d,'a','Return to website ↗'));website.href='/';foot.append(website,uiNode(d,'small','APPARITION / WORKSHOP CONTROL'));const sizeControl=uiNode(d,'button','Larger navigation','admin-nav-size');
 sizeControl.type='button';
 const key='apparition.command.largeNavigation';
 const applySize=large=>{
  sidebar.dataset.large=String(large);sizeControl.setAttribute('aria-pressed',String(large));
 };
 let large=false;
 try{large=d.defaultView.localStorage.getItem(key)==='yes'}catch{}
 applySize(large);
 sizeControl.addEventListener('click',()=>{
  const on=sidebar.dataset.large!=='true';applySize(on);
  try{d.defaultView.localStorage.setItem(key,on?'yes':'no')}catch{}
  sizeControl.scrollIntoView?.({block:'nearest'});
 });
 const preferences=uiNode(d,'div',undefined,'admin-nav-preferences');
 preferences.append(sizeControl,pins.toggle);
 sidebar.append(finder,preferences,pins.editor,nav,foot);
 const backdrop=uiNode(d,'button',undefined,'admin-nav-backdrop');backdrop.type='button';backdrop.tabIndex=-1;backdrop.setAttribute('aria-label','Close workspace navigation');backdrop.hidden=true;main.before(top,sidebar,backdrop);
 const ownsTitle=main.hasAttribute('data-admin-workspace-owns-title');
 const invoice=main.id==='invoice';const chrome=invoice?uiNode(d,'section',undefined,'admin-main admin-route-intro'):main;if(invoice)main.before(chrome);
 let header=conjure||invoice?null:main.querySelector('.admin-title');if(!header&&!ownsTitle){header=uiNode(d,'div',undefined,'admin-title');const heading=conjure||invoice?uiNode(d,'h1',invoice?'Invoice':'Conjure'):main.querySelector('h1')||uiNode(d,'h1','Workspace');header.append(heading);chrome.prepend(header);}header?.classList.add('admin-page-header');header?.querySelector('.eyebrow')?.remove();main.querySelector(':scope > .eyebrow')?.remove();
 const breadcrumb=uiNode(d,'nav',undefined,'admin-breadcrumb');breadcrumb.setAttribute('aria-label','Breadcrumb');const home=exit(uiNode(d,'a','COMMAND'));home.href='/admin/';const slash=uiNode(d,'span','/');slash.setAttribute('aria-hidden','true');const context=uiNode(d,'span');context.setAttribute('aria-current','location');breadcrumb.append(home,slash,context);if(header)header.before(breadcrumb);else chrome.prepend(breadcrumb);
 const description=uiNode(d,'p',undefined,'admin-page-description');description.dataset.workspaceDescription='true';(header||breadcrumb).after(description);prepareCatalogue(d);prepareSalesContent(d);
 const tabsFor=id=>['overview','omniscience','dominion'].includes(id)?[
  ['overview','Overview','/admin/overview/'],['omniscience','Financials','/admin/omniscience/'],['dominion','Stock & packing','/admin/dominion/']
 ]:['templates','email'].includes(id)?[['templates','Templates','/admin/email-templates/'],['email','Preview','/admin/email-preview/']]:null;
 const parentFor=id=>({omniscience:'overview',dominion:'overview',email:'templates',external:'marketplace'}[id]||id);
 const paint=()=>{const id=workspaceFor(d.location),route=adminRoutes.find(r=>r.id===id),parent=adminRoutes.find(r=>r.id===parentFor(id));d.body.dataset.adminWorkspace=id;for(const a of nav.querySelectorAll('a')){if(a.dataset.workspace===parentFor(id))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}const tabs=tabsFor(id);context.textContent=(parent?.group||'Workspace')+' / '+(parent?.label||'Workspace')+(tabs&&id!==parentFor(id)?' / '+tabs.find(t=>t[0]===id)[1]:'');description.textContent=workspaceDescriptions[id]||'';
  const previous=chrome.querySelector('[data-command-subtabs]');if(previous)previous.remove();
  if(tabs){const sub=uiNode(d,'nav',undefined,'command-subtabs');sub.dataset.commandSubtabs='true';sub.setAttribute('aria-label',parent.label+' views');for(const [key,label,url] of tabs){const a=exit(uiNode(d,'a',label));a.href=url;if(key===id)a.setAttribute('aria-current','page');sub.append(a);}description.after(sub);}if(d.location.pathname.includes('/site-operations/')&&route)header.querySelector('h1').textContent=route.label;};paint();d.defaultView.addEventListener('hashchange',paint);
 d.addEventListener('keydown',event=>{
  if(conjure||event.isComposing||event.defaultPrevented)return;
  if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&!event.altKey&&event.key.toLowerCase()==='k'&&!event.repeat&&
    !event.target.closest?.('input,select,textarea,[contenteditable]')&&!d.querySelector('dialog[open],[role="dialog"][aria-modal="true"]:not(#admin-sidebar):not([hidden])')&&d.body.classList.contains('admin-authorized')){
   event.preventDefault();if(narrow.matches&&!open){open=true;sync()}
   sidebar.scrollTop=0;query.focus();query.select();return;
  }
 });
 const narrow=d.defaultView.matchMedia('(max-width:1050px)');let open=false;
 const sync=()=>{sidebar.inert=narrow.matches&&!open;main.inert=narrow.matches&&open;chrome.inert=narrow.matches&&open;session.inert=brand.inert=narrow.matches&&open;backdrop.hidden=!narrow.matches||!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close workspace navigation':'Open workspace navigation');d.body.toggleAttribute('data-admin-menu-open',open);if(narrow.matches&&open){sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');}else{sidebar.removeAttribute('role');sidebar.removeAttribute('aria-modal');}};
 const close=(returnFocus=false)=>{open=false;sync();sidebar.querySelector('.admin-pin-editor')?.dispatchEvent(new d.defaultView.Event('command:reset'));const field=sidebar.querySelector('.admin-finder input');if(field?.value){field.value='';field.dispatchEvent(new d.defaultView.Event('input'))}if(returnFocus&&toggle.isConnected)toggle.focus();};sync();
 const focusWorkspace=()=> (nav.querySelector('[aria-current=page]')||nav.querySelector('a'))?.focus();
 narrow.addEventListener('change',()=>{
  const active=d.activeElement;
  close(narrow.matches&&sidebar.contains(active));
  if(!narrow.matches&&active===toggle)focusWorkspace();
 });
 toggle.addEventListener('click',()=>{
  if(!narrow.matches)return;
  if(open){close(true);return}open=true;sync();focusWorkspace();
 });
 backdrop.addEventListener('click',()=>close(true));sidebar.addEventListener('click',e=>{if(e.target.closest('a'))close(false);});
 d.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing)return;
  if(!open||!narrow.matches)return;if(event.key==='Escape'){event.preventDefault();close(true);}else if(event.key==='Tab'){const controls=[toggle,...Array.from(sidebar.querySelectorAll('a[href],button:not([disabled])')).filter(el=>!el.closest('[hidden]'))],first=controls[0],last=controls.at(-1);if(event.shiftKey&&d.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&d.activeElement===last){event.preventDefault();first.focus();}}});
 const size=()=>d.body.style.setProperty('--admin-topbar-height',top.getBoundingClientRect().height+'px');const Observer=d.defaultView.ResizeObserver;if(typeof Observer==='function')new Observer(size).observe(top);size();bindAdminDialogs(d);shells.set(d,{top,close});return top;
}
