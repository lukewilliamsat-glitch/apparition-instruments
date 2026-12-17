import {currentOperationsRepository} from '../../backend/operations-admin.mjs?build=gigapass-1';
const pounds=n=>'£'+(n/100).toFixed(2);
function amount(field){
 if(!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(field.value)||!field.validity.valid)throw Error('Enter a valid price with up to two decimal places.');
 return Math.round(Number(field.value)*100);
}
function canonical(v){return JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);}
export function bootDelivery({document:d=globalThis.document,repo=currentOperationsRepository()}={}){
 const by=id=>d.getElementById(id),form=by('delivery-form'),rows=by('delivery-methods'),save=by('delivery-save'),add=by('delivery-add'),controls=by('delivery-controls'),retry=by('retry');
 const {free,threshold}=form.elements, originals=new WeakMap();
 let state,active,busy=false,serial=0,previewSequence=0,previewTimer,selected='standard';
 const subtotal=by('preview-subtotal');form.noValidate=true;
 const put=(id,value)=>by(id).textContent=value;
 const priceText=n=>Number.isSafeInteger(n)?pounds(n):'Unavailable';
 const previewClear=message=>{by('preview-options').replaceChildren();put('preview-total','—');put('preview-note',message);};
 async function loadCosts(){
  try{const c=await repo.deliveryCostIntelligence();
   if(!c||!Number.isSafeInteger(c.orders))throw Error();
   put('collected',priceText(c.postageMinor));put('shipping',priceText(c.shippingMinor));put('contribution',priceText(c.contributionMinor));
   put('collected-note',c.orders+' verified paid orders · gross, before refunds');
   put('shipping-note',c.shippingOrders+' of '+c.orders+' orders with confirmed actual postage'+(c.shippingOrders<c.orders?' · recorded costs only':''));
   put('contribution-note',c.contributionMinor==null?'Incomplete actual postage or packaging evidence ('+c.packagingOrders+'/'+c.orders+' packaging confirmed).':'Gross postage less actual shipping and packaging');
  }catch{for(const id of ['collected','shipping','contribution'])put(id,'Unavailable');put('shipping-note','Financial Core data unavailable');put('contribution-note','No estimated figures shown');}
 }
 function schedulePreview(c){
  clearTimeout(previewTimer);const seq=++previewSequence;
  if(!c){previewClear('Enter valid delivery settings to preview.');return;}
  let sub;try{sub=amount(subtotal);}catch{previewClear('Enter a valid basket subtotal.');return;}
  previewClear('Calculating checkout…');
  previewTimer=setTimeout(async()=>{
   try{const opts=await repo.deliveryPreview(c,sub,[]);if(seq!==previewSequence)return;
    if(!Array.isArray(opts)||!opts.length||opts.some(x=>!Number.isSafeInteger(x.price)||x.price<0))throw Error();
    if(!opts.some(x=>x.id===selected))selected=opts[0].id;
    const options=by('preview-options');options.replaceChildren();
    function total(){const opt=opts.find(x=>x.id===selected);put('preview-total',pounds(sub+opt.price));}
    for(const opt of opts){const label=d.createElement('label'),radio=d.createElement('input'),name=d.createElement('span'),fee=d.createElement('strong');
     label.className='preview-option';radio.type='radio';radio.name='preview-service';radio.value=opt.id;radio.checked=selected===opt.id;radio.onchange=()=>{selected=opt.id;total();};
     name.textContent=opt.name;fee.textContent=opt.price===0?'FREE':pounds(opt.price);label.append(radio,name,fee);options.append(label);
    }
    put('preview-note',opts[0].price===0?'This basket qualifies for free standard delivery.':c.freeEnabled?'Free standard delivery from '+pounds(c.freeThreshold)+'.':'Standard postage applies.');total();
   }catch{if(seq===previewSequence)previewClear('Checkout preview unavailable. Your saved settings are unchanged.');}
  },180);
 }
 const say=(text,error=false)=>{by('delivery-status').textContent=text;by('delivery-status').dataset.error=String(error);};
 function append(method,first=false){
  const row=d.createElement('div');row.className='delivery-entry';originals.set(row,method);
  const kind=d.createElement('span');kind.className='method-kind';kind.textContent=first?'STANDARD · DEFAULT':'ADDITIONAL SERVICE';row.append(kind);
  function field(label,opts){
   const l=d.createElement('label'),i=d.createElement('input');l.textContent=label;Object.assign(i,{required:true},opts);l.append(i);row.append(l);return i;
  }
  field(first?'Standard delivery':'Delivery option',{name:'methodName',maxLength:60,value:method.name});
  field(first?'Standard price (£)':'Price (£)',{name:'price',type:'number',min:'0',max:'999.99',step:'0.01',value:(method.price/100).toFixed(2)});
  if(!first){
   const remove=d.createElement('button');remove.type='button';remove.textContent='Remove';
   remove.onclick=()=>{row.remove();changed();add.focus();};row.append(remove);
  }
  rows.append(row);
 }
 function config(){
  const names=new Set();
  const methods=Array.from(rows.children,row=>{
   const prior=originals.get(row),[title,price]=row.querySelectorAll('input'),name=title.value.trim();
   if(!name||names.has(name.toLowerCase()))throw Error('Give each delivery option a different name.');
   names.add(name.toLowerCase());
   return {...prior,name,price:amount(price),description:prior.name===name&&prior.description?prior.description:name};
  });
  return {...active,methods,freeEnabled:free.checked,freeThreshold:free.checked?amount(threshold):active.freeThreshold};
 }
 function changed(){
  threshold.disabled=!free.checked;by('limit').hidden=!free.checked;
  add.disabled=rows.children.length>=5;
  save.disabled=true;
  try{
   const c=config(),fee=pounds(c.methods[0].price);
   by('delivery-summary').textContent=c.promo||c.overrides.length?'Existing promotional or product rules still apply.':
    c.freeEnabled?'Standard delivery is '+fee+' below '+pounds(c.freeThreshold)+' and free from '+pounds(c.freeThreshold)+'.':'Standard delivery is '+fee+' on all orders.';
   const dirty=canonical(c)!==canonical(active);
   put('service-count',String(c.methods.length));put('standard-cost',pounds(c.methods[0].price));put('free-cost',c.freeEnabled?pounds(c.freeThreshold):'Off');
   put('unsaved',dirty?'Unsaved changes':'No unsaved changes');save.disabled=busy||!dirty;
   schedulePreview(c);
  }catch(e){by('delivery-summary').textContent=e.message;put('unsaved','Check unsaved settings');schedulePreview(null);}
 }
 function paint(next){
  state=next;active=state.active||state.legacy;
  rows.replaceChildren();active.methods.forEach((m,i)=>append(m,i===0));
  free.checked=active.freeEnabled;threshold.value=(active.freeThreshold/100).toFixed(2);form.hidden=false;changed();
 }
 async function refresh(){
  if(busy)return;busy=true;controls.disabled=true;save.disabled=true;retry.hidden=true;
  try{paint(await repo.deliveryRead());say(state.draft&&canonical(state.draft)!==canonical(active)?'Showing live rates. Saving will replace the outstanding draft.':'');}
  catch{say('Unable to load rates. Check your admin session and reload.',true);retry.hidden=false;form.hidden=true;}
  finally{busy=false;controls.disabled=false;if(!form.hidden){changed();void loadCosts();}}
 }
 retry.onclick=refresh;
 subtotal.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
 add.onclick=()=>{
  let id;do{id='option-'+(++serial);}while([...active.methods,...Array.from(rows.children,r=>originals.get(r))].some(m=>m.id===id));
  append({id,name:'',price:0,description:'',minOrder:0,minUnits:0,dispatchDays:1,deliveryDays:3});changed();rows.lastElementChild.querySelector('input').focus();
 };
 form.oninput=event=>{if(event.target.type==='radio')return;if(event.target===subtotal){try{schedulePreview(config());}catch{schedulePreview(null);}return;}if(retry.hidden)say('');changed();};
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||save.disabled||!controls.checkValidity())return;
  const c=config();busy=true;controls.disabled=true;save.disabled=true;say('Saving…');
  try{
   const draft=await repo.deliveryWrite(state.revision,'draft',c);
   if(draft.revision!==state.revision+1||canonical(draft.draft)!==canonical(c))throw Error();
   const live=await repo.deliveryWrite(draft.revision,'activate',null);
   if(live.revision!==draft.revision+1||canonical(live.active)!==canonical(c))throw Error();
   paint(live);say('Saved. New checkouts use these rates.');
  }catch{say('Could not verify live rates. Reload before making further changes. Reloading discards unsaved edits.',true);retry.hidden=false;}
  finally{busy=false;if(retry.hidden){controls.disabled=false;changed();}}
 };
 return {ready:refresh(),refresh};
}
if(typeof document!=='undefined'&&!document.body.hasAttribute('data-overseer-fixture')&&document.querySelector('#delivery-workbench'))bootDelivery();
