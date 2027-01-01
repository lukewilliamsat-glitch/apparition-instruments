// Load the synthesiser only when requested. Native dialog keeps underlying
// build controls inert, even if the caller is itself a comparison dialog.
export async function listenInRoom(trigger,setup,quiet){
 if(trigger.disabled||document.querySelector('.lr79-modal[open]'))return;
 quiet();
 const modal=document.createElement('dialog');
 modal.className='lr79-modal';modal.setAttribute('aria-label','The Listening Room');
 modal.innerHTML='<div class="lr-top"><strong>The Listening <em>Room.</em></strong><button type="button" autofocus aria-label="Close Listening Room" data-dismiss>×</button></div><div class="lr-slot"><p role="status">Opening the player…</p></div>';
 document.body.append(modal);
 const slot=modal.querySelector('.lr-slot'),parent=trigger.closest('dialog');
 const close=()=>{if(modal.open)modal.close()};
 let audio;
 modal.addEventListener('close',()=>{
  parent?.removeEventListener('close',close);
  window.removeEventListener('pagehide',close);
  audio?.destroy();modal.remove();
  if(trigger.isConnected&&(!parent||parent.open))trigger.focus({preventScroll:true});
 },{once:true});
 window.addEventListener('pagehide',close);
 parent?.addEventListener('close',close);
 modal.querySelector('[data-dismiss]').addEventListener('click',close);
 modal.showModal();
 try{
  const [{mountDeck},{studioSession}]=await Promise.all([
   import('../../listening-room/player.mjs?v=249'),import('./session.mjs?v=79a&cx=88')]);
  if(!modal.open)return;
  audio=mountDeck(slot,studioSession(setup));
 }catch{
  slot.textContent='The loop player couldn’t open. Close this window and try a single string instead.';
 }
}
