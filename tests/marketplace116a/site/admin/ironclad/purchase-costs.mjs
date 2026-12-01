export const purchaseChargeNames={freight:'Postage cost',duty:'Import duty',nonRecoverableTax:'Non-recoverable tax',extra:'Other evidenced purchasing charges',credit:'Supplier credits'};

export function postageAmount(charges){
 const value=charges?.freight;
 return Number.isSafeInteger(value)&&value>=0?value:null;
}

export function purchaseUnitText(totalMinor,quantity){
 if(!Number.isSafeInteger(totalMinor)||!Number.isSafeInteger(quantity)||quantity<1)return 'Unavailable';
 const scaled=(BigInt(totalMinor)*100n+BigInt(Math.floor(quantity/2)))/BigInt(quantity);
 return '£'+String(scaled/10000n)+'.'+String(scaled%10000n).padStart(4,'0');
}
