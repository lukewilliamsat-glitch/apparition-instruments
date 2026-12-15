import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const read=p=>readFileSync(resolve(root,p),'utf8'),write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Exact anchor mismatch: '+a);return s.replace(a,()=>b)};
const app='admin/ironclad/app.mjs',helper='admin/ironclad/return-review.mjs';
const code=String.raw`
export function adjustmentPayload({componentId,expected,expectedRevision,quantity,reason,kind,inspection,reference}){
 const result={componentId,expected,expectedRevision,quantity,reason,kind};
 if(kind!=='return')return result;
 const ref=String(reference??'').trim();
 const why=String(reason??'').trim();
 if(inspection!=='saleable')throw Error('Inspect the returned units and confirm they are saleable before releasing stock.');
 if(!Number.isSafeInteger(quantity)||quantity<=Number(expected))throw Error('A return must increase the physical count.');
 if(ref.length<8||ref.length>100||/[\x00-\x1f\x7f]/.test(ref))throw Error('Enter an inspection reference of 8–100 characters.');
 if(why.length<5||why.length+13+ref.length>300)throw Error('Enter a return reason that, with the inspection reference, fits within 300 characters.');
 return {...result,reason:why,returnReview:{inspected:true,condition:'saleable',reference:ref}};
}
export function unenrolledIds(rows){
 return [...new Set(rows.filter(r=>r.stock_unit==='item'&&r.revision==null&&Number(r.physical)>0).map(r=>r.component_id))];
}
`;
write(helper,code);
let s=read(app);
s="import {adjustmentPayload,unenrolledIds} from './return-review.mjs?build=nexus-restoration';\n"+s;
s=once(s,"  box.append(table(['Component','Physical','Available'","  const unenrolled=unenrolledIds(rows);\n  if(unenrolled.length)box.append(el('p',unenrolled.length+' component(s) on this page need an opening stock count before acquisition costs can be recorded.'),actions(button('Count unenrolled stock on this page',()=>go('stocktakes',{componentIds:unenrolled.slice(0,50).join(',')}))));\n  box.append(table(['Component','Physical','Available'");
s=once(s,"kind=field('Adjustment type',{value:'adjustment',options:[['adjustment','Manual adjustment'],['damage','Damage or loss'],['return','Authorised return']]});","kind=field('Adjustment type',{value:'adjustment',options:[['adjustment','Manual adjustment'],['damage','Damage or loss'],['return','Authorised return']]}),inspection=field('Return inspection (returns only)',{value:'unconfirmed',options:[['unconfirmed','Not confirmed / quarantined'],['saleable','Physically inspected · saleable']]}),reference=field('Return inspection reference (returns only)',{});");
s=once(s,"form('Correct physical count','',[count,kind,reason],'Save adjustment',()=>write('adjust',{componentId:r.component_id,expected:r.physical,expectedRevision:r.revision,quantity:int(count.value()),reason:reason.value(),kind:kind.value()},'Audited stock adjustment saved.'))","form('Correct physical count','For returns, physically inspect the units and enter a unique inspection reference. A cash refund alone does not release stock. Quarantined or damaged returns must not be added as saleable stock.',[count,kind,reason,inspection,reference],'Save adjustment',()=>write('adjust',adjustmentPayload({componentId:r.component_id,expected:r.physical,expectedRevision:r.revision,quantity:int(count.value()),reason:reason.value(),kind:kind.value(),inspection:inspection.value(),reference:reference.value()}),'Audited stock adjustment saved.'))");
write(app,s);
let touched=[];
for(const file of readdirSync(resolve(root,'admin/ironclad'))){
 if(!/\.(mjs|html)$/.test(file)||file==='app.mjs'||file==='return-review.mjs')continue;
 const path='admin/ironclad/'+file,src=read(path);
 const next=src.replace(/(app\.mjs|entry\.mjs)\?build=[\w-]+/g,'$1?build=nexus-restoration');
 if(next!==src){write(path,next);touched.push(path)}
}
assert.ok(touched.length>0,'Cache chain not updated');
const {adjustmentPayload,unenrolledIds}=await import(pathToFileURL(resolve(root,helper)).href);
const base={componentId:'fixture',expected:5,expectedRevision:7,quantity:6,reason:'Inspected return',kind:'return',inspection:'saleable',reference:'QC-000001'};
assert.deepEqual(adjustmentPayload(base).returnReview,{inspected:true,condition:'saleable',reference:'QC-000001'});
for(const patch of [{inspection:'unconfirmed'},{reference:'short'},{quantity:5},{reference:'QC-00001\nbad'}])assert.throws(()=>adjustmentPayload({...base,...patch}));
assert.equal(adjustmentPayload({...base,kind:'adjustment',inspection:'unconfirmed'}).returnReview,undefined);
assert.deepEqual(unenrolledIds([{component_id:'a',stock_unit:'item',revision:null,physical:4},{component_id:'b',stock_unit:'item',revision:1,physical:3},{component_id:'c',stock_unit:'item',revision:null,physical:0},{component_id:'d',stock_unit:'metre',revision:null,physical:9}]),['a']);
console.log('Return payload validation, non-return compatibility, unenrolled stock scope and cache chain verified: '+touched.join(', '));
