import fs from 'node:fs';
function modify(path,edits){
 let s=fs.readFileSync(path,'utf8');
 for(const [before,after] of edits){if(s.split(before).length!==2)throw Error('Unexpected baseline: '+path+' '+before.slice(0,100));s=s.replace(before,after);}
 fs.writeFileSync(path,s);
}
modify('static/backend/operations-admin.mjs',[
 ["deliveryRead:()=>rpc('overseer_delivery_admin_read'),","deliveryRead:()=>rpc('overseer_delivery_admin_read'),deliveryCostIntelligence:()=>rpc('overseer_delivery_cost_intelligence'),"]
]);
modify('static/admin/ironclad/app.mjs',[
 ["quantity=int(l.quantity.value().trim(),minimum,100000)","quantity=int(l.quantity.value().trim().replace(/\\.0+$/,''),minimum,100000)"],
 ["const raw=q.value().trim(), left=","const raw=q.value().trim().replace(/\\.0+$/,''), left="],
 ["options,inputMode,max=300}={})=>{","options,inputMode,max=300,min,step,maxValue}={})=>{"],
 ["else{i.type=type;i.maxLength=max;if(inputMode)i.inputMode=inputMode;}","else{i.type=type;if(type!=='number')i.maxLength=max;if(inputMode)i.inputMode=inputMode;if(min!=null)i.min=String(min);if(step!=null)i.step=String(step);if(maxValue!=null)i.max=String(maxValue);}"],
 ["box.append(actions(button('New purchase order',()=>go('purchases',{editor:'new'}),true),button('Quick stock purchase',()=>go('purchases',{editor:'quick'}))),toolbar);","box.append(actions(button('Record purchase & receive stock',()=>go('purchases',{editor:'quick'}),true),button('Create purchase order',()=>go('purchases',{editor:'new'}))),toolbar);"],
 ["value:String(l.quantity||1),inputMode:'numeric'","value:String(l.quantity||1),type:'number',min:Math.max(1,l.received||0),maxValue:100000,step:1,inputMode:'numeric'"],
 ["Component cost for the full quantity (£GBP)","Total component cost (£)"],
 ["async function searchChoices(){","let searchSerial=0,searchTimer;\n   async function searchChoices(){\n    const serial=++searchSerial;"],
 ["setChoices(next,choice.value());if(!choice.value()&&next.length===1)","if(serial!==searchSerial||!row.isConnected||term!==search.value().trim())return;\n    setChoices(next,choice.value());if(!choice.value()&&next.length===1)"],
 ["search.i.addEventListener('keydown',e=>","search.i.addEventListener('input',()=>{clearTimeout(searchTimer);searchSerial++;searchTimer=setTimeout(()=>searchChoices().catch(e=>{if(e.name!=='AbortError')report(e)}),250);});\n   search.i.addEventListener('keydown',e=>"],
 ["quick?'Record purchase and stock':'Save purchase draft'","quick?'Record purchase & receive stock':'Save purchase draft'"],
 ["group(currency.wrap,evidence.wrap,...exceptional.map(x=>x.wrap),method.wrap,paymentTreatment.wrap,paymentEvidence.wrap)","group(currency.wrap,evidence.wrap,...exceptional.map(x=>x.wrap),method.wrap,paid.wrap,paymentTreatment.wrap,paymentEvidence.wrap)"],
 ["if(draft?.method==='manual'||exceptional.some(x=>Number(x.value())))advanced.open=true;","if(payment||draft?.method==='manual'||exceptional.some(x=>Number(x.value())))advanced.open=true;"],
 ["f.insertBefore(group(paid.wrap,...(draft?[reason.wrap]:[])),footer);","if(draft)f.insertBefore(group(reason.wrap),footer);"],
 ["{value:'',inputMode:'numeric'}),lot:field('Manufacturer lot for '+l.component_id)","{value:'',type:'number',min:0,maxValue:Number(l.quantity)-Number(l.received),step:1,inputMode:'numeric'}),lot:field('Manufacturer lot for '+l.component_id)"],
 ["s.append(form('Receive delivery','Enter only units arriving in this delivery. Leave unused lines blank. Each receipt adds to stock. Use Stocktake for an existing count.',[ref,notes,...lineFields.flatMap(l=>[l.q,l.lot])],'Receive selected quantities',\n    ()=>write('receive',{id:r.id,reference:ref.value(),notes:notes.value(),lines:receiptLines(lineFields)},'Receipt saved and physical stock updated.')));",
 "const receive=form('Receive delivery','Enter only units arriving now. Use Stocktake for stock already on hand.',[ref,notes,...lineFields.flatMap(l=>[l.q,l.lot])],'Receive selected quantities',\n    ()=>write('receive',{id:r.id,reference:ref.value(),notes:notes.value(),lines:receiptLines(lineFields)},'Receipt saved and physical stock updated.'));\n    receive.insertBefore(actions(button('Fill all outstanding quantities',()=>{for(const {l,q} of lineFields)q.i.value=String(l.quantity-l.received);})),receive.querySelector('.actions'));s.append(receive);"]
]);
// Cache-bust the changed app import without changing the global admin gate.
const entry='static/admin/ironclad/entry.mjs';
let source=fs.readFileSync(entry,'utf8');
if(!/\.\/app\.mjs\?build=[\w-]+/.test(source))throw Error('Unexpected procurement entry');
fs.writeFileSync(entry,source.replace(/\.\/app\.mjs\?build=[\w-]+/,'./app.mjs?build=gigapass-1'));
modify('static/admin/ironclad/index.html', [['data-admin-entry="./entry.mjs?build=unlock-receipts-1"','data-admin-entry="./entry.mjs?build=gigapass-1"']]);
