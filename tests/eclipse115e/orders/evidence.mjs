import {draftAcquisition} from '../ironclad/model.mjs?build=nocturne89-nexus';
const known=row=>Number.isSafeInteger(row?.minor)&&row.minor>=0&&row.state!=='unknown';
export function applyRecordedEvidence(document,evidence){
 if(evidence?.version!==1||!Array.isArray(evidence.acquisition)||evidence.acquisition.length>100)throw Error('Order cost evidence is unavailable.');
 const draft=structuredClone(document),conflicts=[],missing=[],byLine=new Map();
 for(const row of evidence.acquisition){
  if(!Number.isInteger(row.line_index)||row.line_index<0||row.line_index>=draft.lines.length)continue;
  byLine.set(row.line_index,byLine.has(row.line_index)?null:row);
 }
 for(const [i,line] of draft.lines.entries()){
  if(line.costState!=='unknown'&&line.unitCostMicro!==null)continue;
  const row=byLine.get(i);
  // Prefer the frozen line allocation so unit rounding cannot change its pennies.
  const allocated=Number.isSafeInteger(row?.line_cost_minor)&&row.line_cost_minor>=0
   ?{...row,batch_total_minor:row.line_cost_minor,batch_quantity:row.quantity}:row;
  const updated=allocated&&draftAcquisition(line,allocated);
  if(updated)draft.lines[i]=updated;
  else missing.push('Missing order-specific acquisition evidence for '+line.label+'.');
 }
 for(const key of ['packaging','shipping']){
  const recorded=evidence[key],current=draft.costs[key];
  if(!known(recorded)){
   if(!known(current))missing.push(key==='packaging'?'No completed packaging batch cost.':'Actual postage has not been recorded.');
   continue;
  }
  if(current.state==='confirmed'||key==='packaging'&&draft.fulfilmentSnapshot){
   if(current.minor!==recorded.minor)conflicts.push('Saved '+key+' differs from QUARTERMASTER. Review the recorded evidence in advanced reconciliation.');
   continue;
  }
  draft.costs[key]=structuredClone(recorded);
 }
 return {document:draft,conflicts,missing};
}
export function updateDiscount(document,minor,basis='included'){
 const draft=structuredClone(document),reserved='eclipse115e-discount';
 if(minor!==null&&(!Number.isSafeInteger(minor)||minor<0||minor>1e12))throw Error('Enter a valid discount.');
 if(!['included','additional'].includes(basis))throw Error('Choose the discount basis.');
 const before=draft.adjustments.find(row=>row.id===reserved);
 if(before&&(before.kind!=='revenue'||before.source!=='Admin recorded an additional order discount.'))throw Error('Review the existing discount adjustment in advanced reconciliation.');
 draft.adjustments=draft.adjustments.filter(row=>row.id!==reserved);
 draft.discount={kind:minor===null?'none':'included',minor:minor??0,percentage:''};
 if(basis==='additional'&&minor!==null&&minor>0){
  const products=draft.lines.reduce((sum,line)=>sum+line.unitPriceMinor*line.quantity-(line.priceBasis==='before_discount'?(line.discountMinor??0):0),0);
  if(minor>products)throw Error('The discount exceeds product income.');
  draft.adjustments.push({id:reserved,kind:'revenue',minor:-minor,state:'confirmed',source:'Admin recorded an additional order discount.'});
 }
 return draft;
}
