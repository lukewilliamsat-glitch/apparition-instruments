import {applyRecordedEvidence} from './evidence.mjs?build=eclipse122-legacy-cost';
import {financeSummary,partialContribution} from './eclipse-model.mjs?build=coronation122';
export const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export function resolveFinancialEvidence({order,record,evidence,document}){
 if(!order||!record||record.orderId!==order.id||record.orderBasisMatches!==true||!record.orderBasisHash||evidence?.orderId!==order.id||evidence.orderBasisHash!==record.orderBasisHash)throw Error('Order financial basis changed or evidence unavailable.');
 const resolved=applyRecordedEvidence(document,evidence,order);
 const summary=summariseFinancialEvidence(resolved.document,true,resolved.conflicts);
 return {...resolved,summary,derived:canonical(resolved.document)!==canonical(document)};
}
export function summariseFinancialEvidence(document,current=true,conflicts=[]){
 const result=financeSummary(document,current);
 if(conflicts.length)return {...result,status:'Requires attention',contribution:null,margin:null,partial:null,attention:true};
 return {...result,partial:current&&result.contribution===null?partialContribution(document,result.calculation):null};
}
