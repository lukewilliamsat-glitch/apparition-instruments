import {$,esc,printPage,fmt} from '../lab/ui.mjs';
import {api} from '../lab/shelf.mjs';
import {label,categories,validateReceipt,display,delta,percent,pairsText,isCode,url} from './measurement.mjs';
const form=$('#lookup'),status=$('#status'),panel=$('#result'),input=form.elements.code;
let epoch=0,cancel,validUntil=0,expiry;
function expire(){
 if(!validUntil)return;
 if(Date.now()>=validUntil){
  clear();status.textContent='Recheck the certificate for its latest status.'
 }
}
function clear(){
 epoch++;cancel?.abort();cancel=null;clearTimeout(expiry);validUntil=0;
 status.textContent='';panel.replaceChildren();$('.paper')?.remove()
}
function html(data,result,qr){
 const {category,readings,issued,code}=data;
 return `<article class="box receipt">
 <div class="line"><span class="key"><svg class="seal" viewBox="0 0 42 42" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="21" cy="21" r="20"/><circle cx="21" cy="21" r="16" stroke-dasharray="2 3"/><path d="m12 21 6 6 12-13" stroke-width="2.5"/></svg>Recorded by Apparition Instruments</span><small>Issued ${fmt(issued)} UTC</small></div>
 <h2>${esc(categories[category])}</h2>
 <p>Visual inspection and function check recorded. All listed measurements are within the workshop limits shown.</p>
 ${readings.map(r=>`<div class="reading"><strong>${label(r.key,category)}</strong><div><span>Nominal</span>${display(r.key,r.nominal)}</div><div><span>Measured</span><strong class="mint">${display(r.key,r.value)}</strong></div><div><span>Limit ±${r.tol/100}%</span>${percent(delta(r.value,r.nominal))}</div></div>`).join('')}
 ${result.pairs.length?'<p>'+esc(pairsText(result,data))+'</p>':''}
 <div class="verify-foot"><div><span class="stamp">Certificate reference</span><p><code>${code}</code></p>
 <small>Scan to recheck status at apparitioninstruments.co.uk/verified/</small></div><img class="qr" src="${qr}" alt="QR code to recheck this reference"></div></article>`
}
async function lookup(print=false){
 const raw=input.value.trim(),code=raw.replace(/^https:\/\/apparitioninstruments\.co\.uk\/verified\/#/i,'').toLowerCase();
 clear();const seq=epoch;
 if(!isCode(code)){status.textContent='Enter the full 36-character reference from your card.';return}
 input.value=code;cancel=new AbortController();
 status.textContent='Checking the workshop register…';
 const timer=setTimeout(()=>{if(seq===epoch)cancel.abort()},14000);
 try{
  const data=await api('rpc/ai266_verify',null,{code},cancel.signal);
  if(seq!==epoch)return;
  if(!data){status.textContent='No record found. Check the reference or contact us.';return}
  if(data.status==='withdrawn'){status.textContent='Certificate withdrawn. Contact Apparition for the latest record.';return}
  const result=validateReceipt(data,code);
  const QR=(await import('../initiation/qr.mjs')).default;
  const qr=await QR.toDataURL(url(code),{margin:4,scale:10,errorCorrectionLevel:'M'});
  if(seq!==epoch)return;
  const rendered=html(data,result,qr);
  panel.innerHTML=rendered+'<div class="actions rule"><button id="print-checked">Print or save PDF</button><a href="/lab/aftercare/">Installation checklist →</a></div>';
  $('#print-checked').onclick=()=>lookup(true);
  validUntil=Date.now()+300000;expiry=setTimeout(expire,300100);
  import('./compare.mjs').then(({links})=>{
   if(seq===epoch)panel.insertAdjacentHTML('beforeend',links(data))
  }).catch(()=>{});
  status.textContent='Certificate verified · checked at '+new Date().toLocaleTimeString('en-GB')+' · valid on screen for five minutes';
  if(print){
   await panel.querySelector('img').decode();
   if(seq===epoch)printPage('Apparition Verified',rendered)
  }
 }catch{if(seq===epoch){panel.replaceChildren();status.textContent='Unable to confirm the record right now. Try again before relying on this certificate.'}}
 finally{clearTimeout(timer)}
}
function fromLink(){
 const code=location.hash.slice(1);clear();
 if(code){input.value=code;history.replaceState(null,'',location.pathname);lookup()}
}
form.onsubmit=e=>{e.preventDefault();lookup()};
form.onreset=clear;input.oninput=clear;
document.addEventListener('visibilitychange',expire);
window.addEventListener('pagehide',clear);
window.addEventListener('hashchange',fromLink);
window.addEventListener('pageshow',e=>{if(e.persisted&&input.value)lookup()});
fromLink();
