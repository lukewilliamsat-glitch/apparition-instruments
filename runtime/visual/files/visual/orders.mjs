import {commercialOrderDay} from '/admin/orders/commercial-date.mjs?build=sentinel77a-c1';
const names=['Overview','Items','Financials','Fulfilment','Aftercare','History'];
const node=(tag,text,cls)=>{
 const item=document.createElement(tag);
 if(text)item.textContent=text;
 if(cls)item.className=cls;
 return item;
};
let controller,observer,previous,active='Overview';
export function resetOrderWorkspace(){
 controller?.abort();observer?.disconnect();
 const root=document.querySelector('#order-detail'),form=root.querySelector('#order-status-form');
 // This form owns a long-lived submission handler. Return it before showOrder clears its host.
 if(form&&form.parentElement!==root)root.append(form);
 root.querySelector('#vc-order-bar')?.replaceChildren(root.querySelector('#detail-title'));
}
export function mountOrderWorkspace(order){
 const root=document.querySelector('#detail-content'),bar=document.querySelector('#vc-order-bar'),summary=root.querySelector('#order-summary');
 if(!bar||!summary)return;
 controller=new AbortController();
 const {signal}=controller;
 const fresh=previous!==order.id;
 previous=order.id;
 const labels=Array.from(summary.children,x=>x.textContent);
 const title=bar.querySelector('#detail-title');
 const identity=node('div',null,'vc-order-identity');
 identity.append(title,node('span',commercialOrderDay(order)),summary);
 root.querySelector('.admin-order-sections')?.remove();
 const cards=node('div',null,'vc-metrics'),tabs=node('div',null,'vc-tabs');
 tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Order workspace');
 bar.append(identity,cards,tabs);
 const panels={},buttons={};
 for(const name of names){
  const tab=buttons[name]=node('button',name),panel=panels[name]=node('section',null,'vc-order-panel');
  tab.type='button';tab.id='vc-tab-'+name;tab.setAttribute('role','tab');
  panel.id='vc-panel-'+name;panel.setAttribute('role','tabpanel');panel.tabIndex=0;
  tab.setAttribute('aria-controls',panel.id);panel.setAttribute('aria-labelledby',tab.id);
  tab.addEventListener('click',()=>select(name,true));
  tabs.append(tab);
 }
 const finance=root.querySelector(':scope > .finance-record'),history=root.querySelector('#order-history'),cols=root.querySelector('.order-columns');
 const fulfil=panels.Fulfilment,form=document.querySelector('#order-status-form');
 const original=[...root.children];
 const overview=panels.Overview,brief=node('section',null,'vc-brief'),attention=node('section',null,'vc-attention'),timeline=node('section',null,'vc-timeline');
 brief.append(node('h3','Order items'));
 const items=original.filter(x=>x.matches('.order-item'));
 for(const item of items){
  const line=node('div');
  line.append(node('span',item.querySelector('h3')?.textContent),node('strong',item.querySelector('p')?.textContent));
  brief.append(line);
 }
 const jump=(name,label)=>{
  const btn=node('button',label,'vc-jump');btn.type='button';
  btn.addEventListener('click',()=>select(name,true));return btn;
 };
 brief.append(jump('Items','View item details →'));
 const top=node('div',null,'vc-summary-grid');
 top.append(brief);
 if(cols){
  const meta=cols.lastElementChild,details=node('details',null,'vc-details');
  if(meta&&meta!==cols.firstElementChild){
   const compact=node('div',null,'vc-meta');
   for(const value of [labels[0],order.externalReference])if(value)compact.append(node('span',value));
   details.append(node('summary','All order details'),meta);
   cols.append(compact,details);
  }
  top.append(cols);
 }
 const exception=node('p');
 attention.append(node('h3','Financial review'),exception,jump('Financials','Review financials →'));
 timeline.append(node('h3','Order lifecycle'));
 const stages=node('div');
 for(const [label,value] of [['Order date',commercialOrderDay(order)],['Payment',labels[1]],['Fulfilment',labels[2]]]){
  const stage=node('div');stage.append(node('small',label),node('strong',value||'Unavailable'));stages.append(stage);
 }
 timeline.append(stages,jump('History','View history →'),jump('Fulfilment','Manage fulfilment →'));
 overview.append(top,attention,timeline);
 for(const item of original){
  if(item===cols)continue;
  if(item===finance)panels.Financials.append(item);
  else if(item===history){item.open=true;panels.History.append(item)}
  else if(item.matches('.order-aftercare'))panels.Aftercare.append(item);
  else if(item.matches('.order-email-status'))fulfil.append(item);
  else if(item.matches('#order-items,.order-item,#order-pricing,dl'))panels.Items.append(item);
  else if(item.matches('.watchtower-order-actions'))identity.append(item);
  else if(item.matches('.order-date-correction'))panels.History.append(item);
  else if(item.matches('button')&&item.textContent==='Edit Order'){item.classList.add('vc-edit');identity.insertBefore(item,identity.querySelector('.watchtower-order-actions'))}
  else if(item.matches('button,.status-message,.storage-note'))overview.prepend(item);
  else overview.append(item);
 }
 const dispatch=document.querySelector('.dispatch-details');
 if(dispatch)fulfil.prepend(dispatch);
 if(form)fulfil.append(form);
 fulfil.prepend(node('h3',labels[2]||'Fulfilment'));
 if(!dispatch&&form?.hidden)fulfil.append(node('p','No further fulfilment step is available.'));
 if(!finance)panels.Financials.append(node('p','No financial record is available for this order state.'));
 if(!panels.Aftercare.children.length)panels.Aftercare.append(node('p','Aftercare is unavailable for this order.'));
 root.append(...Object.values(panels));
 function select(name,focus=false){
  active=name;
  for(const key of names){
   panels[key].hidden=key!==active;buttons[key].setAttribute('aria-selected',String(key===active));
   buttons[key].tabIndex=key===active?0:-1;
  }
  if(focus){
   buttons[name].focus({preventScroll:true});
   buttons[name].scrollIntoView({block:'nearest',inline:'nearest'});
   const top=document.querySelector('.admin-app-topbar')?.getBoundingClientRect().bottom||0;
   if(root.getBoundingClientRect().top<bar.getBoundingClientRect().bottom-1||bar.getBoundingClientRect().top<top)
    window.scrollBy({top:bar.parentElement.getBoundingClientRect().top-top,behavior:'instant'});
  }
 }
 tabs.addEventListener('keydown',event=>{
  const i=names.indexOf(active),n=names.length,target={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[event.key];
  if(target!=null){event.preventDefault();select(names[target],true)}
 });
 function fromLocation(){
  const anchor=document.getElementById(location.hash.slice(1));
  const match=names.find(n=>panels[n].contains(anchor));
  select(match||(new URLSearchParams(location.search).get('financeAudit')==='1'?'Financials':'Overview'));
  if(match)requestAnimationFrame(()=>anchor.scrollIntoView({block:'nearest'}));
 }
 if(fresh)fromLocation();else select(active);
 window.addEventListener('hashchange',fromLocation,{signal});
 // Only mirror formatted ECLIPSE output. All money, evidence and status decisions stay in ECLIPSE.
 function paint(){
  const metrics=[...panels.Financials.querySelectorAll('.watchtower-profit-card')];
  const row=name=>metrics.find(x=>x.querySelector('p')?.textContent.startsWith(name));
  const review=finance?.querySelector('.nocturne-review')?.textContent;
  const session=finance?.querySelector(':scope > p')?.textContent;
  const issue=finance&&['uncertain','denied','expired','unavailable','conflict'].includes(finance.dataset.state);
  const partial=row('Partial contribution'),profit=row('Contribution profit');
  const inputs=[['Order total',labels[3],'Recorded total']];
  for(const [key,item] of [['Acquisition',row('Acquisition')],[partial?'Partial contribution':'Contribution profit',partial||profit],['Contribution margin',row('Contribution margin')]]){
   const detail=item?.querySelector('small')?.textContent;
   const label=item?.querySelector('p')?.textContent;
   const value=item?.querySelector('strong')?.textContent||'Unavailable';
   const qualifier=key==='Acquisition'&&value==='Unknown'?'Cost evidence unavailable':label?.includes('estimated')?'Includes estimated costs':detail||(item?profit?.querySelector('small')?.textContent:'Evidence unavailable');
   inputs.push([key,value,qualifier]);
  }
  cards.replaceChildren(...inputs.map(([label,value,detail])=>{
   const tile=node('div');tile.append(node('span',label),node('strong',value),node('small',detail));return tile;
  }));
  exception.textContent=(issue||session?.startsWith('The original sold items changed')?[session,review].filter(Boolean).join(' · '):review||session)||'Financial evidence unavailable.';
  attention.hidden=!finance;
 }
 if(finance){observer=new MutationObserver(paint);observer.observe(finance,{subtree:true,childList:true,characterData:true})}
 paint();
 document.addEventListener('admin:conceal',()=>{controller.abort();observer?.disconnect();cards.replaceChildren();resetOrderWorkspace();title.textContent='';root.replaceChildren();},{signal,once:true});
}
