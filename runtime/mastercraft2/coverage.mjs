// Input is the authenticated masterwork_bench order snapshot, newest records first.
// Absence of bag links does not imply missing stock, a failed test or dispatch consent.
const checks=['spec','joints','ground','isolation','neck','bridge','output','sweep'];
export function passing(record){
 return record?.pass===true && checks.every(key=>record.checks?.[key]==='pass');
}
export function coverage(order){
 const rows=new Map(),links=[],seen=new Set(),serials=new Map();
 let other=0,expected=0,passed=0,retest=0,measurements=0;
 for(const item of order.lines){
  const kit=item.type==='kit'&&item.family==='les-paul';
  if(!kit&&item.type!=='component'){other++;continue}
  if(!Number.isSafeInteger(item.quantity)||item.quantity<1||item.quantity>10000)throw Error('Check the order quantity.');
  if(kit)expected+=item.quantity;
  for(let i=1;i<=(kit?item.quantity:1);i++){
   const slot=kit?i:0,key=item.line+'/'+slot;
   if(rows.has(key))throw Error('Recheck the order lines.');
   rows.set(key,{item,slot,links:[],count:0,test:null});
  }
 }
 for(const r of order.records){
  const key=r.line+'/'+(r.slot??0),row=rows.get(key);
  if(!row||r.order!==order.reference)throw Error('Recheck the order and workshop links.');
  if(r.kind==='test'){
   if(!row.slot||!r.serial||serials.has(r.serial)&&serials.get(r.serial)!==key||
      row.test&&row.test.serial!==r.serial)throw Error('Check the harness serial and position.');
   if(row.test)continue;
   row.test=r;serials.set(r.serial,key);
   if(Object.entries(row.item.circuit||{}).some(([k,v])=>v!=null&&v!==r.circuit?.[k]))
    throw Error('Saved wiring differs from the order. Review the serial.');
   if(passing(r))passed++;else retest++;
  }else if(r.kind==='link'){
   const p=r.proof;
   if(!(row.slot?row.item.parts.includes(p.component):row.item.component===p.component)||
      ![1,2,4].includes(p.members.length))throw Error('Check the component and bag links.');
   for(const bag of p.members){
    if(!bag.unit||seen.has(bag.unit))throw Error('Check for duplicate bag IDs.');
    seen.add(bag.unit);measurements++;row.count++;
   }
   if(!row.slot&&row.count>row.item.quantity)throw Error('Check the number of bags on this line.');
   links.push(r);row.links.push(r);
  }else throw Error('Unrecognised workshop evidence.');
 }
 const missing=expected-passed-retest;
 const list=[...rows.values()];
 const unlinked=list.reduce((n,r)=>n+(r.slot?0:r.item.quantity-r.count),0);
 const summary=[measurements+' linked readings',expected&&passed+' of '+expected+' harnesses passed',
  missing&&missing+' untested',retest&&retest+' awaiting retest',unlinked&&unlinked+' loose parts without QC cards',
  other&&other+' other lines outside the bench'].filter(Boolean).join(' · ');
 return {list,links,passed,missing,retest,unlinked,other,summary,
  available:!retest&&!missing&&!!(passed||links.length)};
}
