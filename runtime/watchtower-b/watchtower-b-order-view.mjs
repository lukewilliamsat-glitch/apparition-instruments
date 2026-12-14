// Test classification changes operational visibility only, not accounting or stock.
export function inOrderView(order,{testView=false,archiveView=false,attempts=false,tests=null,archived=null,isAttempt,isPaid}){
 if(testView)return tests?.has(order.id)===true;
 if(tests?.has(order.id))return false;
 if(archiveView)return archived?.has(order.id)===true;
 return !archived?.has(order.id)&&(attempts?isAttempt(order):isPaid(order));
}
