import {createAdminAuth} from '../admin-auth.mjs?build=sentinel77a-c1';
import {createAuthenticatedRepositoryTransport} from '../../backend/providers.mjs?build=eclipse115ea';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
export async function testOrders(action,order=null,confirmation=null){
 const signal=AbortSignal.timeout(9000),auth=createAdminAuth();
 const transport=createAuthenticatedRepositoryTransport({accessToken:()=>auth.accessToken({signal,bounded:true})},
 {request:(url,options)=>fetch(url,{...options,signal,cache:'no-store',credentials:'omit',redirect:'error'})});
 const response=await transport.send('rpc/watchtower_b_test_orders',{method:'POST',
 body:{p_action:action,p_order:order,p_confirmation:confirmation}});
 if(!response.ok){await response.body?.cancel().catch(()=>{});throw Error('Test-order action unavailable. Refresh Orders before retrying.');}
 return boundedJSON(response,262144,{signal});
}
export function mountTestOrder({root,order,marked,refresh,message,request=testOrders}){
 if(!marked&&(!['WEBSITE','DIRECT'].includes(order.channel)||order.externalReference))return;
 const doc=root.ownerDocument,section=doc.createElement('section');section.className='eclipse-finance';
 const heading=doc.createElement('h3');heading.textContent='Test order classification';
 const note=doc.createElement('p');note.textContent=marked?'Test order: hidden from ordinary Orders and Checkout attempts. Payment and accounting history remain intact.':'Classify only your own deliberate test. This hides it from ordinary Orders and Checkout attempts; it does not delete payment, stock or financial history.';
 const label=doc.createElement('label');label.textContent='Type '+order.reference+' to confirm ';
 const input=doc.createElement('input');input.autocomplete='off';label.append(input);
 const button=doc.createElement('button');button.type='button';button.className='button';button.textContent=marked?'Remove test classification':'Mark as test order';button.disabled=true;
 const status=doc.createElement('p');status.setAttribute('role','status');
 input.addEventListener('input',()=>{button.disabled=input.value!==order.reference;});
 button.addEventListener('click',async()=>{button.disabled=true;input.disabled=true;
  try{const result=await request(marked?'unmark':'mark',order.id,input.value);
   if(result?.test!==!marked)throw Error('No confirmed classification receipt.');
   await refresh();message.textContent=marked?'Test classification removed. Existing archive status is unchanged.':'Marked as test. Financial history is unchanged.';
  }catch(error){status.textContent=error.message;input.disabled=false;button.disabled=input.value!==order.reference;}
 });
 section.append(heading,note,label,button,status);root.append(section);
}
