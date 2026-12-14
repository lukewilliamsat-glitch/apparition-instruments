export function acquisitionCoverage(row,rate){
 const physical=Number(row.physical),known=Number(row.known_units??0);
 if(!Number.isSafeInteger(physical)||physical<0||!Number.isSafeInteger(known)||known<0||known>physical)return {state:'review',label:'Review stock and batch quantities'};
 if(!physical)return {state:'empty',label:'No stock on hand'};
 if(row.revision==null)return {state:'untracked',label:'Not enrolled · '+physical+' units without costs'};
 if(row.reconciliation||Number(row.covered??0)!==physical)return {state:'review',label:'Stock and batches need reconciliation'};
 if(!known)return {state:'missing',label:'No acquisition cost · '+physical+' units'};
 if(known<physical)return {state:'partial',label:known+'/'+physical+' units costed'};
 return {state:'complete',label:physical+'/'+physical+' units costed'};
}
export const gapCount=rows=>rows.filter(r=>!['complete','empty'].includes(acquisitionCoverage(r).state)).length;
