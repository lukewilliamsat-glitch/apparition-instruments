// All input amounts are integer pence. Use the same cumulative rounding as the receipt writer.
function purchaseAmounts(d,paidAmount,treatment){
 const prices=d.lines.map(l=>l.gbpMinor),counts=d.lines.map(l=>l.quantity);
 if(prices.some(n=>n==null))return null;
 const sum=a=>a.reduce((a,b)=>a+b,0);
 const {freight,nonRecoverableTax,duty,extra,credit}=d.charges;
 const parts=sum(prices),invoice=parts+freight+nonRecoverableTax+duty+extra-credit;
 if(invoice<0)throw Error('The discount exceeds the invoice.');
 const effective=paidAmount??invoice,delta=effective-invoice;
 const exchange=delta!==0&&treatment==='exchange';
 const deliveryMode=exchange?'value':d.method;
 const byValue=n=>{
   if(n&&!parts)throw Error('Enter a positive parts total to share these charges by value.');
   return allocateShared(n,prices);
 };
 const vat=byValue(nonRecoverableTax);
 const delivery=deliveryMode==='value'?byValue(freight):allocateShared(freight,counts);
 const other=[duty,extra,-credit,delta].map(byValue);
 const shares=prices.map((n,i)=>vat[i]+delivery[i]+sum(other.map(row=>row[i])));
 // Currency conversion is settled by the existing payment RPC on the combined value.
 if(exchange){
   const combined=byValue(effective-parts);
   combined.forEach((n,i)=>shares[i]=n);
 }
 if(sum(shares)+parts!==effective||shares.some((n,i)=>n+prices[i]<0))throw Error('Check the purchase costs and credits.');
 return {parts,invoice,effective,delta,shares,vat,delivery,exchange,deliveryMode};
}

function assignAmounts(d,total){
 // Combined splits are safe only when their exact penny results match the preview.
 const weights=d.lines.map(l=>total.deliveryMode==='value'?l.gbpMinor:l.quantity);
 const standard=allocateShared(total.effective-total.parts,weights);
 d.method=total.deliveryMode;
 if(standard.some((n,i)=>n!==total.shares[i])){
   d.method='manual';
   d.lines.forEach((line,i)=>line.allocationMinor=total.shares[i]);
 }
}
