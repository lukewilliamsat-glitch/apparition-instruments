const loading=document.getElementById('rs-loading');
const message=loading.querySelector('span');
const retry=loading.querySelector('a');
retry.href=location.href;
retry.addEventListener('click',e=>{
 if(e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
 e.preventDefault();location.reload();
});
const timer=setTimeout(()=>{message.textContent='Still opening the studio. Check your connection if the controls take a while.';loading.querySelector('a').hidden=false},8500);
import('./studio.mjs?v=240').then(()=>{
 clearTimeout(timer);loading.hidden=true;
 document.getElementById('rs-bench').hidden=false;
 const t=document.getElementById(location.hash.slice(1));
 if(t&&['tone-lab','vault','rs-projects','build-plan','build-steps','bench-tests','guitar-doctor','setup-lab','guitar-tuner','design'].includes(t.id))requestAnimationFrame(()=>t.scrollIntoView({block:'start'}));
}).catch(()=>{
 clearTimeout(timer);
 message.textContent='The studio couldn’t load all of its parts. Please try again. Your saved guitars are unchanged.';
 loading.querySelector('a').hidden=false;
});
