import {code,mark,clear,qrMarker,storageFor,welcomeAvailability} from './welcome.mjs?v=welcome4';
const url=new URL(location.href);
if(url.searchParams.get('ref')==='welcome'){
 url.searchParams.delete('ref');
 history.replaceState(history.state,'',url.href);
 const tab=storageFor(window,'sessionStorage');
 const target=document.querySelector('#mn-intro .mn-title-block > p');
 function message(text){
  if(!target)return;
  target.setAttribute('role','status');
  target.textContent=text;
 }
 // Capture the preference before a fast navigation. Checkout always rechecks
 // the offer and never treats this timestamp as proof of eligibility.
 const saved=mark(tab,qrMarker);
 message('Checking the welcome offer…');
 const live=await welcomeAvailability();
 if(live===true){
  message(saved?'Save 10% on eligible items in your first website order. Shop in this tab and verify your account at checkout. We’ll remember APPARITION10 for one hour.':
   'Your browser couldn’t save the code. Enter '+code+' at checkout to check your first website order.');
 }else{
  clear(tab,qrMarker);
  message(live===false?'The welcome offer isn’t active. You can still browse and check out as a guest.':
   'We couldn’t check the welcome offer. Enter '+code+' at checkout to try again.');
 }
}
