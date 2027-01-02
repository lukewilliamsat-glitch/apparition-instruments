import {readSavedBasket,basketStorageKey} from '../basket-storage.mjs?build=sentinel77a-c1&nf=71c1';
import {readCurrentStore} from '../backend/site-operations.mjs?build=sentinel77a-c1&nf=71c1';
import {assertPurchaseAllowed} from '../operations/purchase-controls.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {catalogue as fresh} from '../workshop/studio/shop-io.mjs';
import {listed} from './parts.mjs';
import {quote,merged} from './upgrade-model.mjs';
let parseBasket;
async function ensureParser(){
 if(!parseBasket)({parseBasket}=await import('../commerce.mjs?build=coronation122b&nf=71c1'));
}
const normal=items=>{
 const safe=parseBasket({version:1,items});
 if(safe.length!==items.length||safe.some(x=>x.record?.legacyReconstructed))throw Error('Review the existing basket before saving or changing it.');
 return safe;
};
export async function snapshot(){await ensureParser();return normal(readSavedBasket().items)}
export async function commit({restore,lines,rig,estimate,current,harness}){
 const recalculate=harness?(await import('./harness/match.mjs')).reprice:null;
 if(harness&&(restore||JSON.stringify(lines)!==JSON.stringify(estimate.resolved.map(({id,quantity})=>({id,quantity})))))throw Error('Check the selected harness lines.');
 const before=readSavedBasket(),fingerprint=JSON.stringify(before);
 await ensureParser();normal(before.items);
 const [live,store]=await Promise.all([fresh(false),readCurrentStore()]);
 assertPurchaseAllowed({apparitionStoreState:store});
 if(window.apparitionStoreState)assertPurchaseAllowed(window);
 const rows=listed(live.records);
 if(!current()||fingerprint!==JSON.stringify(readSavedBasket()))throw Error('Your selection changed. Review the latest basket.');
 if(!restore&&JSON.stringify(recalculate?recalculate(harness,rows):quote(rows,lines,rig))!==JSON.stringify(estimate))throw Error('Pricing or details changed. Reload before adding the package.');
 const items=merged(restore?normal(restore):before.items,restore?[]:lines,rows,()=>crypto.randomUUID());
 normal(items);
 localStorage.setItem(basketStorageKey,JSON.stringify({version:1,items}));
 window.dispatchEvent(new CustomEvent('apparition:basket-changed'));
}
