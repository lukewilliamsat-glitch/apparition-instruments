import {financeDraft} from './finance-ui.mjs?build=marketplace116';
import {withTrustedFacts} from './eclipse-model.mjs?build=sentinel77a-c1';
import {canonical,resolveFinancialEvidence} from './financial-projection.mjs?build=watchtower-b2-consistency';
export async function enrichFinancialRows(ids,value,repository,orders,isActive){
 const byId=new Map(value.records.map(row=>[row.orderId,row]));
 const pending=orders.filter(order=>ids.includes(order.id)&&byId.get(order.id)?.orderBasisMatches!==false&&(byId.has(order.id)||value.complete));
 for(let start=0;start<pending.length&&isActive();start+=4){
  await Promise.all(pending.slice(start,start+4).map(async order=>{
   const existing=byId.get(order.id);
   try{
    const [{record},evidence]=await Promise.all([repository.read(order.id),repository.evidence(order.id)]);
    if(!isActive())return;
    if(existing?(record.revision!==existing.revision||canonical(record.document)!==canonical(existing.document)):record.document!==null)
     throw Error('Financial record changed while loading.');
    const document=record.document||withTrustedFacts(financeDraft(order),order);
    const resolved=resolveFinancialEvidence({order,record,evidence,document});
    byId.set(order.id,{...existing,orderId:order.id,document:resolved.document,orderBasisMatches:true,attention:resolved.conflicts.length>0,summary:resolved.summary,derived:resolved.derived});
   }catch{
    if(isActive())byId.set(order.id,{...existing,orderId:order.id,attention:true});
   }
  }));
 }
 return {...value,records:[...byId.values()]};
}
