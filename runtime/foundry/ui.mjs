// Inserted inside the existing authenticated Armoury mount. Reuse its forms,
// cancellation lifecycle, purchase editor and mutation lock.
const groups={
 overview:['Overview'],inventory:['Inventory','review','batches'],
 purchases:['Procurement','suppliers'],manufacturing:['Manufacturing'],
 stocktakes:['Stock control','movements','measurements','sets','costs']
};
function drawNav(){
 nav.replaceChildren();
 const secondary=actions();
 for(const [key,[title,...children]] of Object.entries(groups)){
  const active=key===view||children.includes(view);
  const b=button(title,()=>go(key));
  if(active){
   b.setAttribute('aria-current','page');
   if(children.length)for(const id of [key,...children]){
    const sub=button(id===key?({inventory:'Stock list',purchases:'Purchase orders',stocktakes:'Stocktake'})[key]:id==='batches'?'Cost evidence':names[id],()=>go(id));
    if(id===view)sub.setAttribute('aria-current','page');
    secondary.append(sub);
   }
  }
  nav.append(b);
 }
 if(view==='inventory')secondary.append(button('Stocktake',()=>go('stocktakes')));
 if(secondary.children.length)nav.append(secondary);
}
function stockMenu(...buttons){
 const menu=el('details');
 menu.append(el('summary','Manage'),actions(...buttons));return menu;
}
function linkTo(label,href){const a=el('a',label);a.href=href;return a;}
async function overview(signal){
 const all=await collectPages(p=>read('inventory',p,signal),'component_id',signal);
 const box=section('Workshop overview','All inventory records · '+all.length+' components');
 const actionsList=el('div',null,'f-cards');
 for(const [name,rows,next,filter] of [
  ['Low stock',all.filter(r=>r.suggested>0),'inventory',{status:'low'}],
  ['Awaiting delivery',all.filter(r=>r.incoming>0),'inventory',{status:'incoming'}],
  ['Check balances',all.filter(r=>r.reconciliation),'inventory',{status:'reconciliation'}],
  ['Check costs',all.filter(r=>!['complete','empty'].includes(acquisitionCoverage(r).state)),'review',{}]
 ]){
  const b=button('',()=>go(next,filter));b.append(el('strong',rows.length),el('span',name));actionsList.append(b);
 }
 box.append(actionsList,actions(button('Record a purchase',()=>go('purchases',{editor:'quick'})),button('Make treble bleeds',()=>go('manufacturing'),true),linkTo('Packing queue','/admin/quartermaster/?section=queue')));
 return [box];
}
async function manufacturing(signal,p){
 const box=section('Make treble bleeds','Choose the finished product, then link its parts once. Record only units you have just made.');
 box.classList.add('f-work');
 let data;
 try{data=await repository.foundry('list',{},null,signal);}
 catch(e){
  if(!/PGRST202|Could not find the function|not activated/.test(e.message))throw e;
  box.append(el('p','Manufacturing is awaiting database activation. Purchasing and existing stock remain available.'));
  return [box];
 }
 const {components,recipes,history}=data;
 const part=id=>components.find(c=>c.id===id);
 const choices=category=>[['','Choose a component'],...components.filter(c=>c.category===category).map(c=>[c.id,c.name+' · '+c.sku+' · '+c.available+' available'])];
 const output=field('Finished treble bleed',{options:choices('treble-bleeds'),value:p.output||recipes[0]?.output||''});
 const desk=el('div'),recent=el('details');
 recent.append(el('summary','Recent builds · '+history.length));
 const cost=m=>m==null?'Unknown':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:2,maximumFractionDigits:6}).format(m/1000000);
 for(const h of history){
  const rec=el('details'),date=new Date(h.builtAt).toLocaleString('en-GB',{timeZone:'Europe/London'});
  rec.append(el('summary',date+' · '+h.output.name+' × '+h.quantity),el('p','Build '+h.reference+' · Recipe '+h.version+' · '+cost(h.unitMicro)+' each'),
   ...h.parts.map(x=>el('p',x.name+' × '+x.take+' · '+x.waste+' lost · '+cost(x.unitMicro)+' each')),
   el('p',h.note),actions(linkTo('Open ARTIFICER','/admin/artificer/?'+new URLSearchParams({component:h.output.id,...(h.batch?{batch:h.batch}:{})})+'#measurement-bench'),
   button('Movements',()=>go('movements',{componentId:h.output.id})),button('Print label',()=>printLabel(box,[h.output.name,h.output.sku+' × '+h.quantity,date,h.reference]))));
  recent.append(rec);
 }
 recent.open=!!p.done;
 box.append(output.wrap,desk,recent);
 const add=()=>linkTo('Add a raw component','/admin/');
 function show(edit=false){
  desk.replaceChildren();
  const id=output.value(),r=recipes.find(x=>x.output===id);
  if(!id){desk.append(el('p','Choose a product to create or use its recipe.'),add());return;}
  if(!r||edit){
   const cap=field('Capacitor',{options:choices('capacitors'),required:true,value:r?.capacitor||''});
   const res=field('Resistor',{options:choices('resistors'),required:true,value:r?.resistor||''});
   const single=field('Capacitor only',{type:'checkbox',value:!!r&&!r.resistor});
   const sync=()=>{res.i.disabled=res.wrap.hidden=single.value();};
   single.i.onchange=sync;sync();
   const formNode=form(r?'Change recipe':'New recipe','One capacitor and one resistor make one unit. Saving a recipe leaves every count unchanged.',[cap,res,single],'Save recipe',async()=>{
    const body={output:id,version:r?.version||0,capacitor:cap.value(),resistor:single.value()?null:res.value(),capOnly:single.value()};
    await write('foundrySave',body,'Recipe saved. No stock moved.',()=>go('manufacturing',{output:id}));
   });
   if(r)formNode.append(button('Cancel',()=>show()));
   desk.append(formNode,el('p','Missing a part? Add it as an individual stock item. Leave website sales off for workshop-only parts.'),add());return;
  }
  const parts=[part(r.capacitor),...(r.resistor?[part(r.resistor)]:[])];
  if(parts.some(x=>!x)){desk.append(el('p','A component needs review.'),button('Change recipe',()=>show(true)));return;}
  const max=Math.min(...parts.map(x=>x.available));
  const recipe=el('section',null,'f-recipe');
  recipe.append(el('p','RECIPE '+r.version+'  /  '+max+' CAN BE MADE','kicker'),
   el('h3',parts.map(x=>'1 × '+x.name).join('  +  ')),el('p',parts.map(x=>x.sku+' · '+x.available+' available').join('   /   ')),
   button('Change recipe',()=>show(true)));
  const number=(label,value=0)=>field(label,{type:'number',value,min:value,step:1,maxValue:99999,required:true});
  const count=number('Finished quantity',1),lost=number('Capacitors lost'),resLost=number('Resistors lost');
  const note=field('Build note or waste reason',{max:200});
  const preview=el('div');preview.setAttribute('aria-live','polite');
  let seq=0;
  const clear=()=>{seq++;preview.replaceChildren();};
  const inputs=[count,...(parts.length===2?[lost,resLost]:[lost]),note];
  const editor=form('Record a build','Waste is deducted separately and excluded from the finished unit cost.',inputs,'Preview build',async()=>{
   clear();const ticket=seq;
   const draft={output:id,version:r.version,quantity:int(count.value(),1,99999),capWaste:int(lost.value()),resWaste:int(resLost.value()),note:note.value().trim()};
   const plan=await repository.foundry('preview',draft,null,signal);
   if(ticket!==seq||!desk.contains(editor))return;
   preview.append(el('h3','Stock after this build'));
   for(const x of [...plan.parts,plan.output]){
    const line=el('div',null,'f-move'),name=el('div');
    name.append(el('strong',x.name),el('small',x.available+' available · '+cost(x.take?x.unitMicro:plan.unitMicro)+' each'));
    line.append(name,el('b',x.take?'−'+x.take:'+'+plan.quantity),el('span',x.before+' → '+x.after));
    preview.append(line);
   }
   if(plan.max<plan.quantity){
    preview.append(el('p','At most '+plan.max+' units can be made. '+plan.parts.filter(x=>x.take>x.available).map(x=>'Short by '+(x.take-x.available)+' × '+x.name+'.').join(' '),'error'));return;
   }
   const unknown=plan.unitMicro==null;
   const confirm=button('Confirm '+plan.quantity+' made',()=>write('foundryMake',{...draft,stamp:plan.stamp,acceptUnknown:unknown},
    'Build recorded once. Finished stock is ready for sale.',()=>go('manufacturing',{output:id,done:true})),true);
   if(unknown){
    const ack=field('Record finished stock with unknown cost',{type:'checkbox'});
    confirm.disabled=true;ack.i.onchange=()=>{confirm.disabled=!ack.value();};
    preview.append(el('p','At least one input has incomplete acquisition evidence. This build will have unknown cost.'),ack.wrap);
   }else preview.append(el('p','Acquisition cost transferred · '+cost(plan.valueMicro)));
   preview.append(actions(confirm,button('Cancel',clear)));
  });
  editor.addEventListener('input',clear);
  const buy=button('Order parts for this quantity',()=>{
   if(!count.i.reportValidity())return;
   const quantity=Number(count.value());
   go('purchases',{editor:'order',intent:'For '+part(id).sku+' × '+quantity+' · recipe '+r.version,
    raw:parts.map(x=>({component_id:x.id,sku:x.sku,name:x.name,quantity}))});
  });
  desk.append(recipe,editor,preview,actions(buy),el('p','Order the full recipe quantity and adjust lines for stock on hand. Receiving a purchase adds loose parts only.'));
 }
 output.i.onchange=()=>show();show();
 return [box];
}
