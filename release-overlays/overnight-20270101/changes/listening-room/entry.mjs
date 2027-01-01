// Activate the Forge comparison only for a recognised, strictly decoded link.
if(location.hash.startsWith('#pickups')){
 try{
  const {listen}=await import('./pickups.mjs?v=249');
  listen(location.hash);
 }catch{
  const note=document.createElement('p');note.setAttribute('role','alert');
  note.textContent='The pickup comparison could not open. Check the full link or return to ';
  const back=document.createElement('a');back.href='/circuit-forge/#pickups';back.textContent='Pickup Lab';
  note.append(back);document.querySelector('#room').replaceChildren(note);
 }
}else await import('./room.mjs?v=249');

