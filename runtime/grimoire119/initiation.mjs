import {readGeneratorURL,installationGuideURL,generatorURL} from '/wiring-generator/session.mjs';
import {specification} from '/les-paul-kits/config.mjs';
const summary=document.querySelector('#installation-summary'),code=document.querySelector('#installation-code');
try{
 const selected=readGeneratorURL(location.search);
 const article=installationGuideURL(selected.state,selected.kit);
 const diagram=generatorURL(selected.state,selected.kit);
 summary.textContent=selected.kit?specification(selected.kit):
  'Representative '+selected.state.guitar+' configuration · '+selected.state.wiring+' wiring · '+selected.state.neckCap+' µF neck / '+selected.state.bridgeCap+' µF bridge · treble bleed '+selected.state.bleed;
 document.querySelector('#installation-article').href=article;
 document.querySelector('#installation-diagram').href=diagram;
 const reference=new URL(article,location.origin);
 // Only the public wiring parameters reconstructed by the established parser are shared.
 document.querySelector('#installation-link').textContent=reference.href;
 document.querySelector('#installation-qr').onclick=async()=>{
  try{
   const {default:QR}=await import('./qr.mjs');
   const canvas=document.createElement('canvas');
   await QR.toCanvas(canvas,reference.href,{width:300,errorCorrectionLevel:'M'});
   canvas.setAttribute('aria-label','QR code for this installation reference');
   code.replaceChildren(canvas);
  }catch{code.textContent='QR generation is unavailable. Use the installation link above.';}
 };
 document.querySelector('#installation-print').onclick=()=>window.print();
 for(const button of document.querySelectorAll('button'))button.disabled=false;
}catch(error){
 summary.textContent='This configuration could not be read. Open the kit builder and create a supported installation reference.';
 for(const button of document.querySelectorAll('button'))button.disabled=true;
}
