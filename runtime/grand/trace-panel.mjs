  const shared=parts.filter(x=>recipes.some(other=>other.output!==id&&[other.capacitor,other.resistor].includes(x.id)));
  for(const x of shared)recipe.append(el('p',x.name+' · '+x.available+' available across all recipes that use this part.'));
  const latest=history.find(h=>h.output.id===id&&!h.historical);
  if(latest){
   const trace=el('div'),at=new Date(latest.builtAt).toLocaleString('en-GB',{timeZone:'Europe/London'});
   const historyLink=button('Stock movements',()=>go('movements',{componentId:id}));
   const message=el('p','Checking recent stock movements…');
   message.setAttribute('role','status');
   trace.append(el('b','Last build · '+at+' · '+latest.quantity+' made'),message,historyLink);
   recipe.append(trace);
   void (async()=>{
    try{
     const rows=await read('movements',{componentId:id,limit:25,offset:0},signal);
     if(signal.aborted||!desk.contains(recipe))return;
     const trail=buildTrace(latest,rows);
     if(!trail)throw Error();
     const state=(label,m)=>label+' '+m.previous+' → '+m.resulting;
     const text=[trail.before&&state('Before build',trail.before),
      'Build '+latest.output.before+' → '+latest.output.after,trail.after&&state('After build',trail.after)].filter(Boolean);
     message.textContent=text.join(' · ');
     if(trail.before||trail.after)trace.insertBefore(el('p','A separate stock change occurred within 15 minutes of this build. Check the movement history and your physical count before making any corrections.'),historyLink);
    }catch{if(!signal.aborted)message.textContent='Check the full movement history for this build.';}
   })();
  }
