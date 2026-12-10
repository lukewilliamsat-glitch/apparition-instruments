export function websiteDiscount(order,item){
 if(order.channel!=='WEBSITE')return 0;
 const p=item.snapshot?.pricing;
 const original=p?.originalUnitPrice??(item.snapshot?.commercialRule?item.snapshot.originalUnitPrice:null);
 if(!Number.isSafeInteger(original)||!Number.isSafeInteger(item.unitPrice)||!Number.isSafeInteger(item.quantity)||
  original<=item.unitPrice||item.unitPrice<1||item.quantity<1)return 0;
 const difference=original-item.unitPrice;
 if(p&&p.unitDiscount!==difference)return 0;
 const total=difference*item.quantity;
 return Number.isSafeInteger(total)?total:0;
}
