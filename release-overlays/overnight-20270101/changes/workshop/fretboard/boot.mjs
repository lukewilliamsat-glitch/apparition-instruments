const loading=document.getElementById('fb-loading');
const message=text=>loading.firstChild.nodeValue=text+' ';
const deadline=setTimeout(()=>message('Taking longer than expected. Reload to try again.'),8000);
import('./board.mjs?v=256').then(({mount})=>{
 mount();loading.hidden=true;
}).catch(()=>{
 document.getElementById('fb-app').hidden=true;
 message('The fretboard couldn’t open. Reload to try again.');
}).finally(()=>clearTimeout(deadline));
