import {publicBackendConfig as config} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {productById} from '../components/catalogue.mjs?build=2e3c45a6836bd5c9a1e6ec39acab027eaeb0bf8f';
import {addPack} from '../commerce.mjs?build=coronation122b';
import {el} from '../basket-ui.mjs?build=coronation122b';

let request;
export async function mountPacks(root,items){
 try{
  const packs=await (request??=fetch(config.url+'/rest/v1/rpc/coronation122b_packs',{method:'POST',headers:{
    apikey:config.publishableKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(7000)})
   .then(r=>{if(!r.ok)throw Error();return r.json();}).catch(()=>{request=undefined;return [];}));
  if(!root.isConnected||!Array.isArray(packs))return;
  const section=el('section','basket-items');
  for(const pack of packs){
   if(!/^[0-9a-f-]{36}$/.test(pack.id)||typeof pack.name!=='string'||!['bundle','addon'].includes(pack.kind))continue;
   const bases=pack.kind==='bundle'?[null]:items.filter(i=>i.product==='component'&&Array.isArray(pack.products)&&
    pack.products.includes(i.sku)&&!(pack.excluded||[]).includes(i.sku));
   for(const base of bases){
    const label=base?productById(base.sku)?.name:null;
    if(base&&!label)continue;
    const row=el('article','basket-item'),status=el('p','status-message');
    row.append(el('h3','',label?label+' + '+pack.name:pack.name),el('p','',String(pack.description||'').slice(0,600)));
    const btn=el('button','button',base?'Apply to one '+label:'Add bundle');btn.type='button';
    btn.addEventListener('click',()=>{try{addPack(pack,base);}catch(error){status.textContent=error.message;}});
    status.setAttribute('role','status');row.append(btn,status);section.append(row);
   }
  }
  if(section.childElementCount){section.prepend(el('h2','','Bundles and compatible add-ons'));root.append(section);}
 }catch{}
}
