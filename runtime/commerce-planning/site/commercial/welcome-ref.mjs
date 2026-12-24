import {mark,qrMarker,storageFor} from './welcome.mjs?v=welcome3';
const url=new URL(location.href);
if(url.searchParams.get('ref')==='welcome'){
 const saved=mark(storageFor(window,'sessionStorage'),qrMarker);
 // Reload or Back after removing a code must not silently reapply it.
 url.searchParams.delete('ref');
 history.replaceState(history.state,'',url.href);
 const target=document.querySelector('#mn-intro .mn-title-block > p');
 if(target){
  target.setAttribute('role','status');
  target.textContent=saved?'We’ll check your welcome code at checkout. Keep shopping in this tab.':
   'Your browser can’t save the welcome code. Enter it manually at checkout.';
 }
}
