import {createAdminAuth} from '../admin-auth.mjs?build=sentinel77a-c1';
import {createAuthenticatedRepositoryTransport} from '../../backend/providers.mjs?build=eclipse115ea';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';

export async function orderRetention(action, order=null, confirmation=null, basis=null){
 const signal=AbortSignal.timeout(9000);
 const auth=createAdminAuth();
 const transport=createAuthenticatedRepositoryTransport({accessToken:()=>auth.accessToken({signal,bounded:true})},
  {request:(url,options)=>fetch(url,{...options,signal,cache:'no-store',credentials:'omit',redirect:'error'})});
 const response=await transport.send('rpc/marketplace116c_order_retention',{method:'POST',
  body:{p_action:action,p_order:order,p_confirmation:confirmation,p_expected:basis}});
 if(!response.ok){
  await response.body?.cancel().catch(()=>{});
  throw Error('The order action could not be confirmed. Refresh Orders and review the current record.');
 }
 return boundedJSON(response,262144,{signal});
}

const impactLabels={payment:'Payment or refund evidence',stock:'Stock or acquisition evidence',reservations:'Reservations',
 exactUnits:'Exact-component allocations',packing:'Packing or dispatch evidence',finance:'Financial evidence',
 provider:'External provider evidence',customer:'Customer ownership or communications',fulfilment:'Fulfilment history'};

export function mountOrderRetention({root,order,archived,refresh,message,request=orderRetention}){
 const document=root.ownerDocument,section=document.createElement('section');
 section.className='eclipse-finance';
 const node=(tag,text)=>{
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
 };
 const button=(text,action)=>{
  const el=node('button',text);
  el.type='button';
  el.className='button';
  el.addEventListener('click',action);
  return el;
 };
 const alert=node('p','');
 alert.setAttribute('role','status');
 const run=async(operation,control)=>{
  control.disabled=true;
  try{await operation();}
  catch(error){alert.textContent=error.message;}
  finally{control.disabled=false;}
 };
 section.append(node('h3','Order archive'),node('p',archived?'Archived in Orders.':'Visible in the main Orders list.'));
 section.append(button(archived?'Restore archived order':'Archive order',event=>run(async()=>{
  await request(archived?'restore':'archive',order.id);
  await refresh();
  message.textContent=archived?'Order restored.':'Order archived.';
 },event.currentTarget)));
 section.append(button('Review test order deletion',event=>run(async()=>{
  const impact=await request('preview',order.id);
  const dialog=node('dialog','');
  const heading=node('h3','Deletion impact for '+impact.reference);
  heading.id='test-order-deletion-heading';
  dialog.setAttribute('aria-labelledby',heading.id);
  const evidence=node('ul','');
  for(const [key,label] of Object.entries(impactLabels)){
   const value=impact.checks?.[key];
   evidence.append(node('li',label+' · '+(value===true?'Present':value===false?'None found':'Unavailable')));
  }
  const dialogAlert=node('p','');
  dialogAlert.setAttribute('role','alert');
  const close=button('Close',()=>dialog.close());
  dialog.append(heading,evidence,dialogAlert,close);
  if(impact.deletable){
   const description=node('p','This will permanently remove the approved fictitious order and retain its audit entry.');
   const label=node('label','Type the order reference to confirm ');
   const input=node('input','');
   label.append(input);
   const confirm=button('Delete fictitious order',async()=>{
    close.disabled=true;
    confirm.disabled=true;
    try{
     const result=await request('delete-test',order.id,input.value,impact.basis);
     if(!result?.deleted)throw Error('There is no confirmed deletion receipt. Refresh Orders before retrying.');
     dialog.close();
     document.defaultView.location.assign(new URL('/admin/orders/?view=attempts',document.URL));
    }catch(error){
     dialogAlert.textContent=error.message;
     close.disabled=false;
    }
   });
   confirm.disabled=true;
   input.addEventListener('input',()=>{confirm.disabled=input.value!==impact.reference;});
   dialog.append(description,label,confirm);
  }else{
   dialogAlert.textContent=impact.ownerApproved?'Commercial evidence protects this order from deletion.':
    'Deletion requires specific owner approval for this fictitious order.';
  }
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  section.append(dialog);
  dialog.showModal();
 },event.currentTarget)),alert);
 root.append(section);
}
