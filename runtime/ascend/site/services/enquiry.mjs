import {createContactController} from '../contact/contact.mjs?v=p09a&build=afbac1358e782b588d222960eebb03f170a026bb';
import {loadCatalogue,priceLabel,composeServiceEnquiry} from './catalogue.mjs?v=114a';
export async function mountServices(document=globalThis.document,{load=loadCatalogue,request=globalThis.fetch}={}){
 const form=document.querySelector('#service-enquiry');if(!form)return;
 const notice=document.querySelector('#enquiry-status'),catalogueStatus=document.querySelector('#catalogue-status'),submit=form.querySelector('[type=submit]');let checking=false;
 const controller=createContactController({form,notice,success:document.querySelector('#enquiry-success'),request});
 const make=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 const links=[...document.querySelectorAll('#service-choices a')];
 const lists=[...document.querySelectorAll('.service-list')];
 const summary=document.getElementById('service-pick');
 function choose(hash,move=false){
  const active=lists.find(l=>'#'+l.id===hash);
  if(!active)return;
  for(const a of links){if(a.hash===hash)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')}
  for(const list of lists)list.hidden=list!==active;
  if(move){
   const target=matchMedia('(max-width:900px)').matches?active:document.getElementById('services');
   target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start',behavior:'instant'});
  }
 }
 // Retain the old package heading deep link as well.
 if(location.hash==='#packages-title')history.replaceState(history.state,'','#packages');
 const open=links.some(a=>a.hash===location.hash);
 choose(open?location.hash:'#setup-maintenance',open);
 for(const link of links)link.addEventListener('click',event=>{
  if(event.ctrlKey||event.shiftKey||event.altKey||event.metaKey)return;
  event.preventDefault();if(location.hash!==link.hash)history.pushState(null,'',link.hash);
  choose(link.hash,true);
 });
 addEventListener('popstate',()=>choose(location.hash,true));
 function selectedService(){
  const select=form.elements.service;
  summary.hidden=!select.value;
  summary.querySelector('[role=status]').textContent=select.selectedOptions[0]?.textContent||'';
  for(const row of document.querySelectorAll('.workshop-card'))row.classList.toggle('is-picked',row.dataset.service===select.value);
 }
 form.elements.service.addEventListener('change',selectedService);
 addEventListener('pageshow',selectedService);
 if(/(?:^|[?&])(?:ap|sf)=/.test(location.search)){
  const banner=document.getElementById('from-forge');
  try{
   const {brief}=await import('./brief.mjs?v=1');
   const text=brief(location.search);
   if(!text||form.elements.electronics.value)throw Error();
   form.elements.electronics.value=text;
   banner.textContent='Signal Forge settings added. Review or edit them under Wiring and pickups before sending.';
  }catch{banner.textContent='Please check the Wiring and pickups field. We could not add the circuit automatically.'}
  banner.hidden=false;
 }
 function render(rows){
  const selected=form.elements.service.value;form.elements.service.replaceChildren(new Option('Choose a service or package','',true,true));form.elements.service.firstChild.disabled=true;
  document.querySelectorAll('[data-service-category]').forEach(container=>{container.replaceChildren();const items=rows.filter(s=>s.category===container.dataset.serviceCategory);if(!items.length)container.append(make('p','Please enquire about work in this category.'));
   for(const service of items){const card=make('article');card.className='workshop-card';card.dataset.service=service.id;
    const price=make('p',priceLabel(service));price.className='service-price';const link=make('a','Select service ↓');link.href='#request-service';link.setAttribute('aria-label','Select '+service.name);
    link.addEventListener('click',()=>{form.elements.service.value=service.id;selectedService()});
    card.append(make('h3',service.name),price,make('p',service.description),link);container.append(card);}
  });
  for(const s of rows)form.elements.service.append(new Option(s.name+' · '+priceLabel(s),s.id));
  if(rows.some(s=>s.id===selected))form.elements.service.value=selected;
  catalogueStatus.textContent=rows.length?'All prices are for labour, in GBP.':'No services are currently listed. Contact us to discuss your requirements.';
  submit.disabled=!rows.length;selectedService();
 }
 // Capture before the shared contact handler: refresh current published wording/price,
 // compose a bounded message, then use its existing send/idempotency behaviour.
 form.addEventListener('submit',async event=>{
  event.preventDefault();event.stopImmediatePropagation();if(checking||!form.reportValidity())return;
  checking=true;submit.disabled=true;
  try{
   const selectedId=form.elements.service.value;
   const rows=await load();
   const current=rows.find(s=>s.id===selectedId);
   if(!current||form.elements.service.value!==selectedId||form.elements.service.selectedOptions[0].textContent!==current.name+' · '+priceLabel(current)){
    render(rows);notice.textContent='The service or its price changed. Review the current details before sending.';notice.dataset.state='error';return;
   }
   form.elements.message.value=composeServiceEnquiry(Object.fromEntries(new FormData(form)),rows);await controller.submit(event);}
  catch(error){notice.textContent=error.message||'Current service details are unavailable. Please try again later.';notice.dataset.state='error';submit.disabled=false;}
  finally{checking=false;}
 },true);
 try{render(await load());}
 catch{catalogueStatus.textContent='Service prices are temporarily unavailable. Please use Contact Us to discuss your requirements.';submit.disabled=true;}
}
if(typeof document!=='undefined')mountServices().catch(()=>{});
