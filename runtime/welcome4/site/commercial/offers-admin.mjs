import {createAdminAuth} from '../admin/admin-auth.mjs?build=sentinel77a-c1';
import {publicBackendConfig as config} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {createPublicComponentRepository} from '../backend/component-data.mjs?v=115d';

const root=document.querySelector('[data-offer-studio]');
const reserved=value=>String(value??'').trim().toUpperCase()==='APPARITION10';
const money=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function appendField(container,label,name,type='text'){
 const wrap=el('label',label+' '),input=el(type==='select'?'select':type==='textarea'?'textarea':'input');
 input.name=name;if(input.tagName==='INPUT')input.type=type;
 wrap.append(input);container.append(wrap);return input;
}
function option(select,value,title){const opt=el('option',title);opt.value=value;select.append(opt);}
function button(container,name,handler){const b=el('button',name);b.type='button';b.className='button';b.addEventListener('click',handler);container.append(b);return b;}
const auth=createAdminAuth();
async function rpc(action,body={}){
 const token=await auth.accessToken();
 const r=await fetch(config.url+'/rest/v1/rpc/coronation122b_'+action,{method:'POST',
  headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(9000),cache:'no-store'});
 const result=await r.json();
 if(!r.ok)throw Error(r.status===401||r.status===403?'Sign in as an authorised administrator.':
  result.code==='40001'?'This offer changed. Reload the workspace before retrying.':String(result.message||'Offer request failed.').slice(0,240));
 return result;
}
const iso=value=>{
 if(!value.trim())return null;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(Date.parse(value)))
  throw Error('Use an ISO date and time with a time zone, such as 2026-12-20T09:00Z.');
 return new Date(value).toISOString();
};
const pence=value=>{
 if(!/^\d+(?:\.\d{1,2})?$/.test(value.trim()))throw Error('Enter a GBP amount with up to two decimal places.');
 return Math.round(Number(value)*100);
};
const selected=input=>[...input.selectedOptions].map(o=>o.value);

async function mount(){
 root.replaceChildren(el('h2','Commercial offers'));
 const welcome=el('a','Manage APPARITION10 in HERALD →');
 welcome.href='/admin/herald/#amplify';root.append(welcome);
 const status=el('p','Loading offers and catalogue…');status.setAttribute('role','status');root.append(status);
 const catalogue=await createPublicComponentRepository({includeImages:false}).list();
 const choices=catalogue.filter(p=>p.active&&p.individually&&p.salePrice>0).sort((a,b)=>a.name.localeCompare(b.name));
 let rows=[],current=null,busy=false,closed=false;
 const picker=appendField(root,'Offer','offer','select');
 const form=el('form');form.className='offer-grid';root.append(form);
 const kind=appendField(form,'Offer type','kind','select');
 for(const [v,label] of [['offer','Discount or multibuy'],['bundle','Bundle'],['addon','Compatible add-on']])option(kind,v,label);
 const name=appendField(form,'Name','name');name.maxLength=120;
 const description=appendField(form,'Description','description','textarea');description.maxLength=600;
 const starts=appendField(form,'Starts (date, time and time zone)','starts'),ends=appendField(form,'Ends (date, time and time zone)','ends');
 const products=appendField(form,'Eligible products','products','select');products.multiple=true;products.size=6;
 for(const p of choices)option(products,p.id,p.name);
 const categories=appendField(form,'Eligible categories','categories','select');categories.multiple=true;
 for(const c of [...new Set(choices.map(p=>p.category))].sort())option(categories,c,c.replaceAll('-',' '));
 const everyone=appendField(form,'All eligible products','all','checkbox');
 const tiers=appendField(form,'Quantity tiers (quantity, type, value)','tiers','textarea');
 const hint=el('p','Enter one tier per line. For example, 2, percent, 10 or 4, package, 12.00. Fixed discounts and package prices use GBP.');
 tiers.parentElement.after(hint);
 const stacking=appendField(form,'Discount stacking','stacking','select');
 option(stacking,'exclusive','Best offer only');option(stacking,'stackable','Allow stacking');
 const code=appendField(form,'Promo code','code');code.maxLength=32;
 const maximum=appendField(form,'Maximum redemptions','maximum','number');maximum.min='1';
 const minimum=appendField(form,'Minimum eligible spend (£)','minimum');minimum.inputMode='decimal';
 const pricing=appendField(form,'Bundle price type','pricing','select');option(pricing,'fixed','Fixed bundle price');option(pricing,'discount','Discount from constituent prices');
 const price=appendField(form,'Pack price or add-on charge (£)','price');price.inputMode='decimal';
 const addPart=appendField(form,'Choose constituent','part','select');
 for(const p of choices.filter(p=>/^AI-[A-Z0-9-]+-S01$/.test(p.sku)))option(addPart,p.id,p.name);
 const partQty=appendField(form,'Constituent quantity','partQuantity','number');partQty.min='1';partQty.max='99';partQty.value='1';
 const partList=el('ul');form.append(partList);
 let parts=[];
 function showParts(){partList.replaceChildren(...parts.map(part=>{
  const row=el('li',part.quantity+' × '+(choices.find(p=>p.id===part.componentId)?.name||part.componentId)+' ');
  button(row,'Remove',()=>{parts=parts.filter(p=>p!==part);showParts();});return row;
 }));}
 const add=button(form,'Add constituent',()=>{
  const id=addPart.value,quantity=Number(partQty.value);
  if(!id||!Number.isInteger(quantity)||quantity<1||quantity>99||parts.some(p=>p.componentId===id)||parts.length===10){
   status.textContent='Choose an unused ordinary component and a valid quantity.';return;
  }
  parts.push({componentId:id,quantity});showParts();
 });
 const instructions=appendField(form,'Add-on compatibility instructions','instructions','textarea');instructions.maxLength=500;
 const actions=el('div');form.append(actions);
 let exclusions=[],priority=20;
 function read(state){
  const data={products:selected(products),categories:kind.value==='offer'?selected(categories):[],exclude:exclusions};
  if(kind.value==='offer'){
   data.all=everyone.checked;data.stacking=stacking.value;
   data.tiers=tiers.value.trim().split('\n').map(line=>{
    const [q,type,val]=line.split(',').map(v=>v.trim());
    if(!['percent','fixed','package'].includes(type)||!val||!/^\d+$/.test(q))throw Error('Enter a quantity, type and value for each tier.');
    return {minimum:Number(q),type,value:pence(val)};
   });
   if(maximum.value)data.maximumRedemptions=Number(maximum.value);
   if(minimum.value)data.minimumSpendMinor=pence(minimum.value);
  }else{
   data.parts=parts;data.priceMinor=pence(price.value);data.pricing=pricing.value;
   if(kind.value==='addon')data.instructions=instructions.value;
  }
  return {kind:kind.value,name:name.value,description:description.value,priority,data,state,
   code:kind.value==='offer'?code.value.trim():null,startsAt:iso(starts.value),endsAt:iso(ends.value)};
 }
 async function action(fn){
  if(busy||closed)return;
  busy=true;form.setAttribute('aria-busy','true');
  const controls=[...root.querySelectorAll('button')];for(const b of controls)b.disabled=true;
  try{await fn();}catch(error){if(!closed)status.textContent=error.message;}
  finally{busy=false;if(!closed){form.removeAttribute('aria-busy');for(const b of controls)b.disabled=false;visibility();}}
 }
 async function save(state){
  if(reserved(current?.code)||reserved(code.value))throw Error('APPARITION10 is reserved. Manage the welcome offer in HERALD.');
  const result=await rpc('save_rule',{p_id:current?.id??null,p_expected:current?.revision??0,p_rule:read(state)});
  await reload(result.id);status.textContent='Saved '+result.name+' as '+result.state+'.';
 }
 let activate,schedule,pause,preview;
 button(actions,'Save changes',()=>action(()=>save(current?.state??'draft')));
 schedule=button(actions,'Schedule',()=>action(()=>save('scheduled')));
 activate=button(actions,'Activate',()=>action(()=>save('active')));
 pause=button(actions,'Deactivate',()=>action(()=>save('paused')));
 const previewFields=el('fieldset');previewFields.append(el('legend','Preview saved offer'));root.append(previewFields);
 const previewProduct=appendField(previewFields,'Sample product','previewProduct','select');
 for(const p of choices)option(previewProduct,p.id,p.name);
 const previewQty=appendField(previewFields,'Quantity','previewQuantity','number');previewQty.value='2';previewQty.min='1';previewQty.max='99';
 preview=button(previewFields,'Preview',()=>action(async()=>{
  const p=await rpc('admin_preview',{p_id:current.id,p_product:previewProduct.value,p_quantity:Number(previewQty.value)});
  status.textContent='Before '+money.format(p.originalMinor/100)+' · saving '+money.format(p.discountMinor/100)+' · merchandise '+money.format(p.subtotalMinor/100)+'.';
 }));
 function visibility(){
  const discount=kind.value==='offer';
  for(const n of [categories,everyone,tiers,stacking,code,maximum,minimum])n.parentElement.hidden=!discount;
  hint.hidden=!discount;
  for(const n of [price,addPart,partQty])n.parentElement.hidden=discount;
  add.hidden=discount;partList.hidden=discount;
  products.parentElement.hidden=kind.value==='bundle';
  pricing.parentElement.hidden=kind.value!=='bundle';instructions.parentElement.hidden=kind.value!=='addon';
  kind.disabled=!!current;
  for(const b of [activate,schedule,pause,preview])b.disabled=busy||!current;
 }
 const show=row=>{
  current=row;kind.value=row?.kind||'offer';name.value=row?.name||'';description.value=row?.description||'';
  starts.value=row?.starts_at||'';ends.value=row?.ends_at||'';code.value=row?.code||'';
  const data=row?.data||{};priority=row?.priority??20;exclusions=data.exclude||[];
  for(const [s,values] of [[products,data.products],[categories,data.categories]])for(const o of s.options)o.selected=(values||[]).includes(o.value);
  everyone.checked=data.all===true;stacking.value=data.stacking||'exclusive';
  tiers.value=(data.tiers||[]).map(t=>[t.minimum,t.type,(t.value/100).toFixed(2)].join(', ')).join('\n');
  maximum.value=data.maximumRedemptions??'';minimum.value=data.minimumSpendMinor===undefined?'':(data.minimumSpendMinor/100).toFixed(2);
  pricing.value=data.pricing||'fixed';price.value=data.priceMinor===undefined?'':(data.priceMinor/100).toFixed(2);
  instructions.value=data.instructions||'';parts=structuredClone(data.parts||[]);showParts();visibility();
 };
 async function reload(id){rows=(await rpc('workspace')).filter(r=>!reserved(r.code));picker.replaceChildren();option(picker,'','New draft');for(const r of rows)option(picker,r.id,r.name+' · '+r.state);picker.value=id||'';show(rows.find(r=>r.id===id));}
 picker.addEventListener('change',()=>show(rows.find(r=>r.id===picker.value)));
 kind.addEventListener('change',visibility);form.addEventListener('submit',event=>event.preventDefault());
 document.addEventListener('admin:conceal',()=>{closed=true;root.replaceChildren();},{once:true});
 await action(async()=>{await reload();status.textContent='Save a draft and preview it before scheduling or activation.';});
}
if(root)mount().catch(()=>{root.replaceChildren(el('h2','Commercial offers'),el('p','Offers could not be loaded. Sign in and retry.'));});
