import {diagram,tests,wiring,bleed,caps,tag,day,qcCard,harnessCard,buildSheets} from './paper.mjs';
const choices=(obj)=>[['','Choose…'],...Object.entries(obj)];
export function station({node,button,field,form,input,select,request,save,params,status,snapshot,go}){
 let ref=params.get('order')||'',line=1,slot=1,target='',active=null;
 const block=(...children)=>{const box=node('div','',{className:'mw-block'});box.append(...children);return box};
 const group=(...children)=>{const box=node('div','',{className:'mw-grid'});box.append(...children);return box};
 const info=text=>node('p',text,{className:'mw-note'});
 const heading=text=>node('h3',text);
 const link=(title,url)=>node('a',title,{href:url,className:'mw-link'});
 const searchOrder=()=>request('order',{order:ref});
 function present(where,nodes,verify){
  const print=button('Print or save PDF',async()=>{
   print.disabled=true;
   try{
    if(verify)await verify();
    await Promise.all([...where.querySelectorAll('img')].map(x=>x.decode()));
    if(where.isConnected&&where.contains(print))window.print();
   }catch(e){where.replaceChildren(info('Refresh the evidence before printing.'));throw e}
   finally{print.disabled=false}
  });
  const close=button('Close preview',async()=>where.replaceChildren());
  document.querySelectorAll('#artificer .mw-sheet').forEach(x=>x.remove());
  where.replaceChildren(group(print,close),...nodes);
  if(where.isConnected)where.scrollIntoView({block:'start'});
 }
 async function certificate(where,item){
  const result=block(info('Checking current readings…'));where.append(result);
  const get=()=>request('proof',{target:item.id});
  const proof=await get();
  if(!result.isConnected)return;
  const check=async()=>{if(JSON.stringify(await get())!==JSON.stringify(proof))throw Error('The measurement has changed. Refresh the register.')};
  present(result,[qcCard(proof)],check);
  where.append(button('Use for an order',async()=>{target=item.id;go('Order & harness')}));
 }
 function history(list,box,out){
  if(!list.length){box.append(info('No saved workshop records.'));return}
  const seen=new Set();
  for(const r of list){
   const row=block();
   if(r.kind==='link'){
    row.append(heading(r.proof.name+' · '+r.proof.members.length+' measured'),info('Line '+r.line+(r.slot?' / Harness '+r.slot:'')+' · '+day(r.at)),
     button('QC card · '+tag(r.proof.id),async()=>present(out,[qcCard(r.proof,r)])));
   }else{
    const previous=seen.has(r.serial);seen.add(r.serial);
    row.append(heading(r.serial+' · '+wiring[r.circuit.wiring]+' wiring'),info(day(r.at)+' · '+r.instrument+' · '+(r.pass?'Pass':'Retest required')+(previous?' · Superseded':'')));
    const details=node('details');details.append(node('summary','Inspection results'));
    for(const [k,label] of Object.entries(tests))details.append(info(label+' · '+r.checks[k]));
    if(r.note)details.append(info(r.note));row.append(details);
    if(!previous&&r.pass){
     const current=async()=>{
      const [latest]=await request('history',{serial:r.serial});
      if(latest?.id!==r.id)throw Error('A newer test exists. Load the latest history.');
     };
     row.append(button('Certificate · '+r.serial,async()=>{await current();present(out,[harnessCard(r)],current)}));
    }
   }
   box.append(row);
  }
 }
 function packet(order,box,out){
  const latest=new Map();
  for(const r of order.records)if(r.kind==='test'&&!latest.has(r.serial))latest.set(r.serial,r);
  const links=order.records.filter(r=>r.kind==='link');
  const held=[...latest.values()].filter(r=>!r.pass);
  if(!order.records.length)return;
  const n=links.reduce((sum,x)=>sum+x.proof.members.length,0);
  box.append(info(n+' measured parts · '+(latest.size-held.length)+' passed harnesses · '+held.length+' awaiting retest'));
  if(held.length){box.append(info('Parcel paperwork held until retest · '+held.map(x=>x.serial).join(', ')));return}
  box.append(info('Includes recorded items only. Check against the pick list in Quartermaster.'),
   button('Preview parcel paperwork',async()=>{
    out.replaceChildren();
    const pages=links.slice().reverse().map(r=>qcCard(r.proof,r));
    for(const r of latest.values())pages.push(harnessCard(r),...buildSheets(r.circuit,await diagram(r.circuit),r.serial));
    const verify=async()=>{
     const current=await request('order',{order:order.id});
     if(current.version!==order.version||JSON.stringify(current.records)!==JSON.stringify(order.records))
      throw Error('Order or inspection records changed. Reopen the order.');
    };
    await verify();
    if(out.isConnected)present(out,pages,verify);
   }));
 }
 function assignment(order,item,box,out){
  const fits=x=>(item.type==='kit'?item.parts.includes(x.component_id):x.component_id===item.component);
  const rows=[...snapshot().sets.filter(x=>x.state==='allocated'),...snapshot().units.filter(x=>x.quality==='accepted'&&!x.setId)].filter(x=>!x.linked&&fits(x));
  const pick=select([['','Choose a bag or set…'],...rows.map(x=>[x.id,tag(x.id)+' · '+x.name+' · '+(x.basis?x.basis.members.length+' matched':x.entered+' '+x.unit_symbol)])]);
  const id=input(target,{maxLength:36,placeholder:'Full bag or set ID'}),review=block();
  if(rows.some(x=>x.id===target))pick.value=target;
  function reset(){review.replaceChildren();out.replaceChildren()}
  pick.onchange=()=>{id.value=pick.value;reset()};id.oninput=()=>{pick.value='';reset()};
  const inspect=button('Check readings',async()=>{
   reset();const chosen=id.value.trim();
   if(!/^[\da-f-]{36}$/i.test(chosen))throw Error('Choose a bag or enter a full identifier.');
   const proof=await request('proof',{target:chosen,order:order.id});
   if(id.value.trim()!==chosen||!review.isConnected)return;
   if(!fits({component_id:proof.component}))throw Error('The measured component does not match this line.');
   const confirm=input('',{type:'checkbox',required:true});
   const check=field('I checked these bag IDs against the physical parts for this line.',confirm);
   review.append(heading(proof.name),...proof.members.map(x=>info(tag(x.unit)+' · '+x.entered+' '+x.symbol+' · '+day(x.measuredAt))),
    form('Link readings to order',[check],async()=>{
     const record=await save('link',{...context(order),target:proof.id,readings:proof.members.map(x=>x.reading),confirmed:confirm.checked});
     if(!record)return;
     target='';status.textContent='Bag readings linked. Stock and packing are unchanged.';
     if(review.isConnected){review.replaceChildren();await draw(active,record)}
    }));
  });
  box.append(block(heading('Link measured parts'),info('Choose from the loaded register or paste the full identifier. This records a permanent QC link. Use Quartermaster for stock and packing.'),
   group(field('Available measurements',pick),field('Bag or set ID',id)),inspect,review));
 }
 const context=order=>order?{order:order.id,line,slot,version:order.version}:{};
 function inspection(order,item,box,out,records){
  const serial=input('',{maxLength:40,required:true,pattern:'[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}',placeholder:'e.g. LP-001'});
  const instrument=input('',{required:true,maxLength:80,minLength:2,placeholder:'Meter or jig ID'});
  const note=node('textarea','',{maxLength:350,rows:2,placeholder:'Record the fault if a test fails'});
  const controls={wiring:select(choices(wiring)),neckCap:select(choices(Object.fromEntries(caps.map(v=>[v,v+' µF'])))),
   bridgeCap:select(choices(Object.fromEntries(caps.map(v=>[v,v+' µF'])))),bleed:select(choices(bleed))};
  const known=records.find(r=>r.kind==='test'&&r.line===line&&r.slot===slot);
  let prior=known||null;
  const recent=info('');
  const prefill=(p,lock=false)=>{for(const [k,e] of Object.entries(controls)){e.value=p?.[k]??'';e.disabled=lock&&!!e.value}};
  if(item){
   prefill(item.circuit,true);
   if(known){serial.value=known.serial;serial.readOnly=true;recent.textContent='Retest of '+known.serial+' · '+day(known.at)}
  }
  const checks={},fields=Object.entries(tests).map(([key,title])=>{
   checks[key]=select([['','Untested'],['pass','Pass'],['fail','Fail']]);checks[key].required=true;
   return field(title,checks[key]);
  });
  const progress=info('0 of 8 checked'),confirmed=input('',{type:'checkbox',required:true});
  const values=map=>Object.fromEntries(Object.entries(map).map(([k,v])=>[k,v.value]));
  function tally(){
   const all=Object.values(values(checks)),failed=all.filter(x=>x==='fail').length;
   progress.textContent=all.filter(Boolean).length+' of 8 checked · '+(failed?failed+' failed · record the fault':all.every(Boolean)?'Ready to record':'Complete every check');
   note.required=failed>0;
  }
  function clear(){
   out.replaceChildren();confirmed.checked=false;
   for(const c of Object.values(checks))c.value='';tally();
  }
  function restrict(){
   const old=controls.wiring.value==='50s';
   if(old)controls.bleed.value='none';
   if(!item?.circuit?.bleed)controls.bleed.disabled=old;
  }
  for(const c of Object.values(controls)){c.required=true;c.onchange=()=>{restrict();clear()}}
  restrict();
  for(const c of Object.values(checks))c.onchange=()=>{tally();confirmed.checked=false};
  const past=block();
  serial.oninput=()=>{prior=null;past.replaceChildren();recent.textContent='';clear()};
  const look=button('Load serial history',async()=>{
   const code=serial.value.trim().toUpperCase();
   if(!serial.checkValidity())throw Error('Enter a serial of 3 to 40 letters, digits, dots, dashes or underscores.');
   const data=await request('history',{serial:code});
   if(serial.value.trim().toUpperCase()!==code||!past.isConnected)return;
   clear();past.replaceChildren();prior=data[0]||null;
   if(prior&&!item)prefill(prior.circuit);
   restrict();history(data,past,out);
   recent.textContent=prior?'Last test · '+day(prior.at)+(prior.order?' · '+prior.order:''):'New serial';
  });
  const drawMap=button('Diagram & installation guide',async()=>{
   const circuit=values(controls),graph=await diagram(circuit);
   if(!out.isConnected||JSON.stringify(circuit)!==JSON.stringify(values(controls)))return;
   present(out,buildSheets(circuit,graph,serial.value.trim().toUpperCase()||'Workshop copy'));
   const links=group(link('Open Wiring Generator ↗',graph.generator),link('Open installation guide ↗',graph.guideURL));
   for(const a of links.children){a.target='_blank';a.rel='noopener noreferrer'}out.prepend(links);
  });
  const body=[heading('Les Paul harness'),group(field('Harness serial',serial),field('Test instrument',instrument)),look,recent,past,
    group(field('Wiring',controls.wiring),field('Neck capacitor',controls.neckCap),field('Bridge capacitor',controls.bridgeCap),field('Treble bleed',controls.bleed)),
    drawMap,heading('Final inspection'),group(...fields),progress,field('Private workshop notes',note),
    field('I tested this harness and verified the specification above.',confirmed)];
  const panel=form('Record harness test',body,async()=>{
   const record=await save('test',{...context(order),serial:serial.value,instrument:instrument.value,circuit:values(controls),
    previous:prior?.id||null,checks:values(checks),note:note.value,confirmed:confirmed.checked});
   if(!record||!panel.isConnected)return;
   status.textContent=record.pass?'Test passed. Certificate ready.':'Test held for rework. Load the serial to retest.';
   if(order){await draw(active,record);return}
   prior=record;clear();note.value='';past.replaceChildren();
   history([record],past,out);recent.textContent=record.pass?'Pass recorded':'Repair and repeat all eight checks.';
   if(record.pass)present(out,[harnessCard(record)],async()=>{
    if((await request('history',{serial:record.serial}))[0]?.id!==record.id)throw Error('Reload the latest test.');
   });
  });
  panel.className='mw-test';box.append(panel);
 }
 async function draw(place,focus){
  active=place;
  const search=input(ref,{placeholder:'AI-…',maxLength:80});
  const find=form('Open order',[field('Paid order reference or ID',search)],async()=>{
   if(!search.value.trim())throw Error('Enter an order reference.');
   ref=search.value.trim();line=slot=1;await draw(place);
  });
  const reset=button('Standalone harness',async()=>{ref='';line=slot=1;target='';await draw(place)});
  const box=block(),out=block(),records=block();out.className='mw-preview';place.replaceChildren(group(find,reset),records,box,out);
  if(!ref){inspection(null,null,box,out,[]);return}
  box.append(info('Checking order…'));
  let order;
  try{order=await searchOrder()}catch(e){box.replaceChildren(info(e.message));return}
  if(!box.isConnected)return;
  search.value=order.reference;
  box.replaceChildren(heading(order.reference+' · '+order.status),
   group(link('Back to order','/admin/orders/?id='+order.id),link('Quartermaster · '+(order.packing||'Open packing'),'/admin/quartermaster/?order='+order.id)));
  records.append(heading('Order records'));packet(order,records,out);history(order.records,records,out);
  if(order.status!=='pending'){box.append(info('Closed order · history only'));return}
  const item=order.lines.find(x=>x.line===line);
  if(!item){box.append(info('No eligible line.'));return}
  const pick=select(order.lines.map(x=>[String(x.line),x.line+' · '+x.name+' × '+x.quantity]));pick.value=String(line);
  pick.onchange=()=>{line=Number(pick.value);slot=1;target='';void draw(place)};
  box.append(field('Order line',pick));
  if(item.type==='kit'&&item.family==='les-paul'){
   if(item.quantity>1){
    const position=input(String(slot),{type:'number',min:1,max:item.quantity,step:1});
    position.onchange=()=>{if(position.value&&position.checkValidity()){slot=Number(position.value);void draw(place)}else position.value=String(slot)};
    box.append(field('Harness number on this line',position));
   }
   box.append(info('Order specification · '+[item.wiring,item.neck,item.bridge,item.bleed,'Selector '+item.selector,'Jack '+item.jack].join(' / ')));
   assignment(order,item,box,out);inspection(order,item,box,out,order.records);
  }else if(item.type==='component')assignment(order,item,box,out);
  else box.append(info('No bench workflow for this line.'));
  if(focus?.proof)present(out,[qcCard(focus.proof,focus)]);
  if(focus?.pass)[...records.querySelectorAll('button')].find(b=>b.textContent==='Certificate · '+focus.serial)?.click();
 }
 return {draw,certificate};
}
