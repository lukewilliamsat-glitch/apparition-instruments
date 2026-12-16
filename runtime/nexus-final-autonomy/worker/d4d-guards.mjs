// This guard applies to provider-driven operations only. Owner/manual financial editing remains separate.
const advertising=f=>f?.category==='advertising'||f?.includes?.includes('advertising');
export function adProjection(doc){
 if(!doc)return [];
 if(!Array.isArray(doc.fees))throw Error('Financial fee document unavailable');
 return doc.fees.filter(advertising);
}
function stable(x){if(Array.isArray(x))return x.map(stable);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])]));return x;}
export function providerAdUnchanged(prior,next){
 if(!next||!Array.isArray(next.fees))return false;
 if(next.feesComplete===true&&prior?.feesComplete!==true)return false;
 return JSON.stringify(stable(adProjection(prior)))===JSON.stringify(stable(adProjection(next)));
}
// Preserve distinct observations even when their transaction identity repeats.
// Exact replays can be deduplicated, contradictory observations must reach the canonical writer.
export function distinctFinanceObservations(rows){
 const seen=new Set(),out=[];
 for(const row of rows){if(!row)continue;const key=JSON.stringify(stable(row));if(!seen.has(key)){seen.add(key);out.push(row);}}
 return out;
}
