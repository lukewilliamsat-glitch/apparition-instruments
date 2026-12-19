// Preserve the storefront's own totals, display strings, checkout guard and basket listeners.
const make=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;return e};
const basket=document.getElementById('basket-content'),checkout=document.getElementById('checkout-content');
const expanded=new Set();
function quantity(article,input){
 const tools=make('div','cv-count'),label=input.closest('label');
 const id=article.dataset.itemId,title=article.querySelector('h2').textContent;
 const keys=[];
 for(const step of [-1,1]){
  const plus=step>0;
  const button=make('button','cv-step',plus?'+':'−');
  button.type='button';button.setAttribute('aria-label',(plus?'Increase':'Decrease')+' quantity for '+title);
  button.addEventListener('click',()=>{
   if(!input.isConnected||input.disabled||input.readOnly||!input.checkValidity())return;
   const old=input.value;plus?input.stepUp():input.stepDown();
   if(old===input.value)return;
   input.dispatchEvent(new Event('change',{bubbles:true}));
   // The original listener renders a new card. Restore focus on that instance only.
   queueMicrotask(()=>{
    const next=[...basket.querySelectorAll('.basket-item')].find(item=>item.dataset.itemId===id);
    const control=next?.querySelectorAll('.cv-step')[plus?1:0];
    (control&&!control.disabled?control:next?.querySelector('input'))?.focus({preventScroll:true});
   });
  });
  keys.push(button);
 }
 function refresh(){
  keys[0].disabled=input.disabled||input.readOnly||input.valueAsNumber<=Number(input.min);
  keys[1].disabled=input.disabled||input.readOnly||input.valueAsNumber>=Number(input.max);
 }
 label.before(tools);tools.append(keys[0],label,keys[1]);refresh();
 input.addEventListener('input',refresh);input.addEventListener('change',refresh);
}
function improveItem(article){
 const specs=article.querySelector('.basket-specs'),head=article.querySelector('.basket-item-header');
 if(!head||!specs)return;
 const kit=article.querySelector('a[href*="les-paul-kits"]');
 const id=article.dataset.itemId;
 const details=make('details','cv-spec');
 const brief=make('summary','',kit?'Kit specification':'Component details');
 details.open=expanded.has(id);
 details.ontoggle=()=>{if(details.isConnected)details.open?expanded.add(id):expanded.delete(id)};
 specs.before(details);details.append(brief,specs);
 const first=make('p','cv-description');
 // Use the same labelled rows as the original card, including units and custom values.
 const keys=kit?['Wiring','Shaft length']:['Value','Resistance','Capacitor','Resistor','Voltage','Taper','Unit price'];
 const terms=[...specs.querySelectorAll('dt')];
 first.textContent=keys.map(key=>terms.find(t=>t.textContent===key)).filter(Boolean)
  .map(t=>t.nextElementSibling.textContent+(t.textContent==='Unit price'?' each':'')).filter(Boolean).join('  ·  ');
 if(first.textContent)head.after(first);
 const input=article.querySelector('.basket-actions input[type=number]');
 if(input)quantity(article,input);
}
// A native select is the checkout controller's single source of delivery options.
// Mirror just the displayed choices. If enhancement fails the select stays visible.
function delivery(select){
 const label=select.closest('label');
 if(!label||!select.options.length)return;
 const group=make('div','cv-delivery');group.setAttribute('role','group');
 const title=make('h3','cv-label',label.firstChild.textContent);
 title.id='cv-rate-title';group.setAttribute('aria-labelledby',title.id);
 group.append(title);
 const buttons=[...select.options].map(option=>{
  const button=make('button','cv-rate');button.type='button';
  const text=option.textContent,split=text.lastIndexOf(' · ');
  button.append(make('span','',split<0?text:text.slice(0,split)));
  if(split>=0)button.append(make('strong','',text.slice(split+3)));
  button.setAttribute('aria-describedby','delivery-method-details');
  button.addEventListener('click',()=>{
   if(!select.isConnected||select.disabled||option.disabled||option.selected)return;
   select.selectedIndex=option.index;
   select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  group.append(button);
  return {button,option};
 });
 function sync(){
  for(const {button,option} of buttons){
   button.disabled=select.disabled||option.disabled;
   button.setAttribute('aria-pressed',String(option.selected));
  }
 }
 select.addEventListener('change',sync);
 new MutationObserver(sync).observe(select,{subtree:true,attributes:true,attributeFilter:['disabled','selected']});
 sync();label.after(group);label.hidden=true;
 document.getElementById('delivery-method-details')?.setAttribute('aria-live','polite');
}
const seen=new WeakSet();
function enhance(root){
 for(const item of root.querySelectorAll('article.basket-item,select[aria-describedby="delivery-method-details"],.basket-total,.empty-basket')){
  if(seen.has(item))continue;
  seen.add(item);
  if(item.matches('article')&&basket)improveItem(item);
  if(item.matches('select'))delivery(item);
  if(item.matches('.basket-total')){
   item.querySelector('.eyebrow').textContent=checkout?'Checkout':'Your selection';
   item.querySelector('h2').textContent=checkout?'Order summary':'Basket summary';
   if(checkout){
    const totals=item.querySelectorAll('.total-line');
    const total=totals[totals.length-1];
    if(total?.firstChild.textContent==='Payable total'){
     total.classList.add('cv-payable');total.setAttribute('role','status');
    }
   }
  }
  if(item.matches('.empty-basket')&&!item.querySelector('button')&&!item.querySelector('a[href*="wiring-kits"]')){
   const kits=make('a','cv-kits','Explore wiring kits →');kits.href='/wiring-kits/';item.append(kits);
  }
 }
 if(checkout){
  const submit=root.querySelector('#checkout-submit'),amount=root.querySelector('.cv-payable span:last-child');
  let due=root.querySelector('.cv-due');
  if(submit&&amount){
   if(!due){
    due=make('div','cv-due');due.append('Payable total',make('strong',''));submit.before(due);
   }
   if(due.lastChild.textContent!==amount.textContent)due.lastChild.textContent=amount.textContent;
  }else due?.remove();
 }
}
const root=basket||checkout;
if(root){
 enhance(root);
 new MutationObserver(()=>enhance(root)).observe(root,{childList:true,subtree:true});
}
