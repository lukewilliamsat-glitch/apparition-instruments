export const factors={pF:1n,nF:1000n,'µF':1000000n,'Ω':1n,'kΩ':1000n,'MΩ':1000000n};
const scale=1000000000n;
export function scaled(value){
 const [whole,fraction='']=String(value).split('.');
 if(!/^\d+$/.test(whole)||!/^\d{0,9}$/.test(fraction.replace(/0+$/,'')))throw Error('Use a positive decimal with at most nine decimal places.');
 return BigInt(whole)*scale+BigInt(fraction.replace(/0+$/,'').padEnd(9,'0')||0);
}
export function matchSets(units,size,bp){
 if(![2,4].includes(size)||!Number.isInteger(bp)||bp<0||bp>2000)throw Error('Enter a valid match tolerance.');
 const groups=new Map();
 for(const unit of units){
  if(unit.quality!=='accepted'||unit.setId||unit.reserved)continue;
  const key=JSON.stringify([unit.component_id,unit.kind,unit.nominal,unit.identity.specs,unit.identity.manufacturer]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({...unit,value:scaled(unit.canonical)});
 }
 let best=null;
 const sets=[];
 for(const rows of groups.values()){
  rows.sort((a,b)=>a.value===b.value?a.id.localeCompare(b.id):a.value<b.value?-1:1);
  for(let i=0;i+size<=rows.length;i++){
   const min=rows[i].value,width=rows[i+size-1].value-min;
   if(width*10000n>min*BigInt(bp))continue;
   if(!best||width*best.min<best.width*min){
    best={width,min,members:rows.slice(i,i+size)};
   }
  }
  for(let i=0;i+size<=rows.length;){
   const min=rows[i].value,width=rows[i+size-1].value-min;
   if(width*10000n>min*BigInt(bp)){i++;continue;}
   sets.push(rows.slice(i,i+=size));
  }
 }
 return {best:best?.members??[],sets};
}
