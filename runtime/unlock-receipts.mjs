import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const dir=process.argv[2]+'/admin/ironclad/';
function read(name){return fs.readFileSync(dir+name,'utf8')}
function replace(src,from,to){
 assert.equal(src.split(from).length,2,'expected unique '+from.slice(0,50));
 return src.replace(from,()=>to);
}
function receiptLines(fields){
 const lines=[];
 for(const {l,q,lot} of fields){
  const raw=q.value().trim(), left=Number(l.quantity)-Number(l.received);
  const label=l.name||l.component_id;
  const fail=msg=>{q.i.focus();throw Error(label+' — '+msg)};
  if(!Number.isSafeInteger(left)||left<1||left>100000)fail('reload the purchase to check its outstanding balance.');
  if(raw===''||/^0+$/.test(raw)){
   if(lot.value().trim())fail('enter a quantity for this lot or clear the lot.');
   continue;
  }
  if(!/^[0-9]+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>left)
   fail('enter 1 to '+left+' whole units for this delivery. Already received '+l.received+' of '+l.quantity+'.');
  lines.push({lineId:l.id,quantity:Number(raw),lot:lot.value()});
 }
 if(!lines.length)throw Error('Enter a positive receipt quantity on at least one line.');
 return lines;
}
const field=(id,quantity,received,v,lot='')=>({l:{id,component_id:id,quantity,received},q:{value:()=>v,i:{focus(){}}},lot:{value:()=>lot}});
const d=v=>field('Duncan',250,101,v), c=v=>field('Classic',50,1,v);
const old=read('app.mjs');
assert.equal(createHash('sha256').update(old).digest('hex'),'7493ccb590348e88fff09a74234409b3e28198f424eb0a446815f698378117ca');
const oldInt=Function(old.match(/const int=.*;/)[0]+'return int')();
assert.throws(()=>oldInt('150',0,149),/valid whole quantity/);
assert.throws(()=>oldInt(' 1 ',0,149),/valid whole quantity/);
assert.deepEqual(receiptLines([d(' 149 '),c('')]),[{lineId:'Duncan',quantity:149,lot:''}]);
assert.deepEqual(receiptLines([d('0'),c('49')]),[{lineId:'Classic',quantity:49,lot:''}]);
assert.deepEqual(receiptLines([d('12'),c('1')]).map(x=>x.quantity),[12,1]);
assert.equal(receiptLines([field('Duncan',250,100,'150')])[0].quantity,150);
for(const bad of ['150','250','-1','1.5','1e2','0x10','Infinity'])assert.throws(()=>receiptLines([d(bad)]),/Duncan.*149/);
assert.throws(()=>receiptLines([d('1'),c('50')]),/Classic.*49/);
assert.throws(()=>receiptLines([d(''),c('0')]),/at least one/);
assert.throws(()=>receiptLines([field('PRS',50,0,'','lot')]),/lot/);
let app=replace(old,'const qtyText=',receiptLines.toString()+'\nconst qtyText=');
app=replace(app,"items.filter(l=>l.quantity>l.received)","items.filter(l=>Number(l.quantity)>Number(l.received))");
app=replace(app,"'Receive quantity for '+l.component_id,{value:'0',required:true}","(l.name||l.component_id)+' · Receive now (up to '+(l.quantity-l.received)+')',{value:'',inputMode:'numeric'}");
app=replace(app,'Repeat receipt references are rejected. Partial receipts create separate acquisition batches.','Enter only units arriving in this delivery. Leave unused lines blank. Each receipt adds to stock. Use Stocktake for an existing count.');
app=replace(app,'lineFields.map(x=>({lineId:x.l.id,quantity:int(x.q.value(),0,x.l.quantity-x.l.received),lot:x.lot.value()})).filter(x=>x.quantity)','receiptLines(lineFields)');
app=replace(app,'const quantity=int(l.quantity.value(),Math.max(1,l.received),100000);', "const minimum=Math.max(1,l.received); let quantity; try{quantity=int(l.quantity.value().trim(),minimum,100000)}catch{throw Error('Purchase line '+(staged.indexOf(l)+1)+' requires a whole purchased quantity from '+minimum+' to 100000. Already received '+l.received+'.')}");
fs.writeFileSync(dir+'app.mjs',app);
for(const file of ['index.html','entry.mjs'])fs.writeFileSync(dir+file,replace(read(file),'build=nexus-restoration','build=unlock-receipts-1'));
console.log('Receipt boundary, partial delivery, sibling and input checks passed.');
