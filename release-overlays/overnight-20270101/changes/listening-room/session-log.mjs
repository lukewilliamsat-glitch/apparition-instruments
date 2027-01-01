export const takes={glass:'Glass · fingerpicked',edge:'Edge · muted pick'};
export const extras=`<div class="lr-takes">
 <div><label>Playing dynamics <select data-touch><option value="natural">Natural</option><option value="light">Light touch</option><option value="hard">Hard attack</option></select></label>
 <a href="/lab/signal/?pair=positions" target="_blank" rel="noopener">Compare neck & bridge →</a></div>
 <p data-peak aria-live="off"></p>
 <details data-history><summary>Listening history</summary>
 <p>Up to 30 completed ABX scores and preferences on this browser. Audio and file names stay out of the log.</p>
 <label><input type="checkbox" data-remember> Keep results on this device</label><ol data-log></ol>
 <button type="button" data-erase>Clear history</button><p role="status" data-message></p></details>
 <small>Glass and Edge are generated electric guitar takes at fixed pitch. Dynamics adjust the attack on the three modelled phrases. Imported or generated takes already have their own tone.</small></div>`;
export function historyLog(root,listen){
 const box=root.querySelector('[data-remember]'),log=root.querySelector('[data-log]'),clear=root.querySelector('[data-erase]'),message=root.querySelector('[data-message]');
 const key='apparition.room.log.v1',enabled=key+'.enabled';
 const read=()=>{const data=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(data)||data.some(x=>typeof x!=='string'))throw Error();return data.slice(0,30)};
 function show(){
  try{
   box.checked=localStorage.getItem(enabled)==='yes';
   const rows=read();
   log.replaceChildren(...rows.map(text=>{const item=document.createElement('li');item.textContent=text;return item}));
   clear.hidden=!rows.length;
  }catch{box.checked=false;message.textContent='History unavailable. Check storage or clear unreadable entries.'}
 }
 show();
 listen(clear,'click',()=>{try{localStorage.removeItem(key);message.textContent='History cleared.';show()}catch{message.textContent='Could not clear history.'}});
 listen(box,'change',()=>{try{localStorage.setItem(enabled,box.checked?'yes':'no');message.textContent=box.checked?'Saving new results here.':'Logging off. Clear history to remove earlier results.'}catch{box.checked=false;message.textContent='Allow site storage to save results.'}});
 return text=>{
  if(!box.checked)return;
  try{
   if(localStorage.getItem(enabled)!=='yes'){show();return}
   localStorage.setItem(key,JSON.stringify([new Date().toLocaleString('en-GB')+' · '+text.slice(0,470),...read()].slice(0,30)));show()
  }catch{message.textContent='Could not save this result.'}
 };
}
export function peakLabel({bins,sampleRate}){
 let k=0,max=-100;const step=sampleRate/(2*bins.length);
 for(let i=Math.ceil(40/step);i<bins.length&&i*step<=16000;i++)if(bins[i]>max){max=bins[i];k=i}
 return k?'Strongest bin ≈ '+Math.round(step*k)+' Hz · '+Math.round(max)+' dBFS · '+step.toFixed(1)+' Hz bins':'No peak above −100 dBFS';
}
