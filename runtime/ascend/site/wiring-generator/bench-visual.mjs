// Precise two-dimensional terminal locations come from the existing diagram.
// The optional turntable is a hardware reference, never an alternate pinout.
import {componentArtwork} from '../electronics/presentation/component-artwork.mjs?build=sentinel77a-c1';

function references(circuit,stage,row) {
  const refs=row ? [row.from,row.to] : stage.references;
  const result=new Map();
  for(const ref of refs) {
    const [id,pin]=ref.split('.');
    const part=id==='harness' ? {id,label:'Example four-control harness'} : circuit.components.find(p=>p.id===id);
    if(!part)continue;
    if(!result.has(id))result.set(id,{part,terminals:[]});
    if(pin)result.get(id).terminals.push(pin);
  }
  return [...result.values()];
}

function technical(node,{part,terminals}) {
  if(part.id==='harness'){
    const img=node('img');img.src='/visual/mastercraft/hero.webp';img.alt='Assembled four-control harness example';return img;
  }
  const bounds={
    pot:[-81,-14,81,160],jack:[-70,-20,70,104],toggle:[-84,-21,84,143],ground:[-47,-20,47,50],
    capacitor:[-66,-35,66,35],resistor:[-66,-32,66,32],dpdt:[-60,-28,60,107],
    blade:[-32,-75,230,156],superswitch:[-32,-75,230,475]
  }[part.type]||[-28,-10,182,146];
  let [x,y,x2,y2]=bounds;
  const spots=Object.entries(part.terminals).map(([name,pin])=>{
    x=Math.min(x,pin.x-18);y=Math.min(y,pin.y-18);x2=Math.max(x2,pin.x+18);y2=Math.max(y2,pin.y+18);
    const active=terminals.includes(name);
    return '<circle cx="'+pin.x+'" cy="'+pin.y+'" r="'+(active?9:4)+'" class="'+(active?'gb-target':'gb-pin')+'"/>';
  });
  const markup=componentArtwork({...part,displaySelectorPosition:false,closedContacts:[],showState:false},{detail:'compact'});
  const block=node('div',null,'gb-ink');
  // componentArtwork uses escaped, graph-owned labels. Co-ordinates are numeric.
  block.innerHTML='<svg viewBox="'+[x,y,x2-x,y2-y].join(' ')+'" data-artwork-system="v2" data-circuit-state="bench" data-presentation="build" aria-hidden="true">'+markup+spots.join('')+'</svg>';
  return block;
}

export function makeVisual({node,button}) {
  const canvas=node('canvas');canvas.tabIndex=0;
  canvas.setAttribute('aria-label','3D reference. Drag or use arrows to rotate. Plus or minus zooms. Home resets.');
  let view='2d',unavailable=false,viewer=null,serial=0,card,items,tab3,tab2,scope=null;
  function reset() {
    serial++;
    viewer?.destroy();viewer=null;
    scope=null;
  }
  function render() {
    const ticket=++serial;
    tab3.setAttribute('aria-pressed',String(view==='3d'));
    tab2.setAttribute('aria-pressed',String(view==='2d'));
    card.dataset.view=view;
    const stage=node('div',null,'gb-scene'),legend=node('div',null,'gb-legend');
    const caption=node('div',null,'gb-caption');
    caption.setAttribute('role','status');
    const photo=items[0]?.part.id==='harness';
    for(const {part} of items)legend.append(node('span',part.label));
    const staticView=()=>{
      stage.replaceChildren();
      stage.classList.toggle('gb-photo',photo);
      for(const item of items)stage.append(technical(node,item));
    };
    card.replaceChildren(stage,legend,caption);
    if(view==='2d'){
      staticView();
      caption.textContent=unavailable?'3D unavailable here. The diagram and checklist still work.':photo?
        'Reference harness. Check the supplied controls against your diagram.' :
        items.some(i=>i.terminals.length)?'Teal rings mark the terminals. Check the orientation on your hardware.':
        'Component reference. Use the full diagram for all connections.';
      return;
    }
    staticView();
    caption.textContent='Preparing the hardware view…';
    const fail=()=>{
      if(ticket!==serial)return;
      unavailable=true;view='2d';reset();tab3.disabled=true;render();
    };
    import('./bench-model.mjs').then(async module=>{
      if(ticket!==serial)return;
      if(!viewer)viewer=module.createBench(canvas,()=>scope?.fail());
      scope={fail};
      const result=await viewer.show(items);
      if(!result || ticket!==serial)return;
      const tools=node('div',null,'gb-tools');
      for(const [action,label,icon] of [['left','Rotate left','↶'],['right','Rotate right','↷'],['out','Zoom out','−'],['in','Zoom in','+'],['reset','Reset view','Reset']]){
        const control=button(icon,()=>viewer.control(action));
        control.setAttribute('aria-label',label);control.title=label;control.dataset.orbit=action;tools.append(control);
      }
      stage.classList.remove('gb-photo');stage.replaceChildren(canvas,tools);
      caption.textContent=(result.marked?'Teal marks the example pot terminal. ':result.illustrated?'Includes an illustrative part. ':'')+
        'Drag to rotate. Check values and pinout against your diagram.';
    }).catch(fail);
  }
  return {
    mount(container,circuit,stage,row) {
      items=references(circuit,stage,row);
      if(!items.length){reset();return;}
      const bar=node('div',null,'gb-strip');
      tab2=button('2D detail',()=>{view='2d';render();});
      tab3=button('Inspect in 3D',()=>{view='3d';render();});
      tab3.disabled=unavailable;
      bar.append(tab2,tab3);card=node('div',null,'gb-plate');
      container.append(bar,card);render();
    },
    reset
  };
}
