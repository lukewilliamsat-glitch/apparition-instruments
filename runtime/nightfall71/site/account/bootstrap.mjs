import {callbackFlags} from '../commercial/welcome.mjs?v=welcome4';
import {publicBackendConfig} from '../backend/public-config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {createAccountApp} from './app.mjs?build=nightfall-0745&v=sf3';

const callback=callbackFlags(location.href);
const {customerAuth}=await import('./client.mjs?build=afbac1358e782b588d222960eebb03f170a026bb');

async function loadOrders(){
 const {data,error}=await customerAuth.getSession();
 if(error||!data?.session?.access_token)throw Error('Account session unavailable');
 const response=await fetch(publicBackendConfig.url+'/functions/v1/my-orders',{
  headers:{apikey:publicBackendConfig.publishableKey,Authorization:'Bearer '+data.session.access_token},cache:'no-store'});
 if(!response.ok)throw Error('Order history unavailable');
 const result=await response.json();
 if(!Array.isArray(result?.orders))throw Error('Order history unavailable');
 return result.orders;
}
const collection=document.getElementById('instrument-collection');
let owner,release,version=0;
function onIdentity(user,{defer=false}={}){
 if(user?.id===owner)return;
 const current=++version;
 release?.();release=null;owner=user?.id;
 collection.replaceChildren();
 if(!owner)return;
 // A checkout sign-in may also complete in another tab. Keep the original
 // tab focused on the basket until the customer asks for their instruments.
 if(defer){
  const button=document.createElement('button');
  button.type='button';button.textContent='Open my guitars →';button.className='gc-primary';
  button.addEventListener('click',open,{once:true});collection.append(button);
 }else open();
 function open(){
 if(version!==current)return;
 collection.textContent='Opening your collection…';
 import('./collection.mjs?v=sf3').then(({mountCollection})=>{
  if(version===current)release=mountCollection(collection,customerAuth,owner);
 }).catch(()=>{if(version===current)collection.textContent='The collection could not be opened. Your orders are still available below.';});
 }
}
createAccountApp({auth:customerAuth,document,location,history,loadOrders,onIdentity,callback}).start();
