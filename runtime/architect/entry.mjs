// Lazy enhancement. Forge remains available if this optional module fails.
if(shell&&circuit){
 const launchStudy=(parent,label,view)=>{
  const button=el('button',label);button.type='button';button.dataset.architectOpen=view;
  button.setAttribute('aria-haspopup','dialog');parent.append(button);
  button.addEventListener('click',async()=>{
   button.disabled=true;
   try{
    const {openStudio}=await import('./ARCHITECT_VERSION/studio.mjs');
    button.disabled=false;button.focus({preventScroll:true});
    openStudio({circuit,view,selection,apply(value){
     const old=instrument,prior=circuit,priorSelection=selection;
     try{
      instrument=normaliseInstrument(value);selection=null;configureInstrument();
      if(!render())throw Error('The circuit could not be applied.');
     }catch(error){
      instrument=old;circuit=prior;selection=priorSelection;
      if(instrument)configureInstrument();
      throw error;
     }
    },trace(id){
     shell.selectView('circuit');choose('component',id);mount.querySelector('[data-component="'+id+'"]')?.focus({preventScroll:true});
    }});
   }catch{button.disabled=false;button.textContent='Retry '+label;$('#forge-status').textContent='Engineering view unavailable. Your Forge design remains here.';}
  });
  return button;
 };
 const launch=launchStudy(shell.appbar,'Engineering','study');
 shell.appbar.querySelector('a').before(launch);
 $('#forge-signal-title').after(launchStudy($('.forge-response-content'),'Compare circuits & tolerances','study'));
 $('#forge-inspection').before(launchStudy(propsRoot(),'Inspect parts in 3D','inspect'));
 partsRoot.prepend(launchStudy(partsRoot,'Parts, diagram & print','build'));
 function propsRoot(){return $('#forge-inspection').parentElement;}
}

function extendedStudy(){
 const s=circuit?.state;
 return ['les-paul','sg'].includes(s?.guitar)&&!s.switching?.length&&(s.position==='both'||s.wiring!=='modern');
}
