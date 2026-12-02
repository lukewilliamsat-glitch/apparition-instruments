import {publicBackendConfig} from '../backend/public-config.mjs';
import {defaults,lesPaul,resolveLesPaulKit} from '../les-paul-kits/config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {circuitForKit} from '../les-paul-kits/diagram.mjs';
import {readGeneratorURL} from '../wiring-generator/session.mjs';
import {storefrontProduct} from '../components/catalogue.mjs';
import {eligibleProduct,productURL,productDetails,physicalRows} from '../products/model.mjs?v=p11ef';
import {publicProduct,visualSelection,setRuntimeAssociations} from './contract.mjs?v=115d';

const form=document.querySelector('#kit-options');
const card=document.querySelector('#live-preview');
const diagram=document.querySelector('#diagram-scroll');
const diagramMount=document.querySelector('#diagram-mount');

const focusParts={
  pot0:['Neck volume','potentiometers','Adjusts the neck pickup output.'],
  pot1:['Neck tone','potentiometers','Works with the neck capacitor to reduce treble.'],
  pot2:['Bridge volume','potentiometers','Adjusts the bridge pickup output.'],
  pot3:['Bridge tone','potentiometers','Works with the bridge capacitor to reduce treble.'],
  cap0:['Neck capacitor','neckToneCapacitor','Sets the tone circuit’s roll-off with the neck tone control.'],
  cap1:['Bridge capacitor','bridgeToneCapacitor','Sets the tone circuit’s roll-off with the bridge tone control.']
};
const compact=matchMedia('(max-width:1279px)');
function node(tag,style,text){
  const n=document.createElement(tag);
  if(style)n.className=style;
  if(text)n.textContent=text;
  return n;
}
function link(text,href){
  const a=node('a',null,text);
  a.href=href;
  return a;
}
function mount(){
  let viewer=null,pending=null,selection=null,selectedKey="",renderedKey="",attemptKey="",kit=null,mode='2d',visible=false,unavailable='',rendererFailed=false,updateGeneration=0;
  const buttons=new Map();
  const diagramTools=[...card.querySelectorAll('.kit-view-controls,#kit-view-note,.diagram-tools,.diagram-selection,.diagram-specs,.diagram-note')];
  const tools=node('div','architect-modes');
  tools.setAttribute('role','group');
  tools.setAttribute('aria-label','Harness visualisation');
  for(const [value,label] of [['2d','2D diagram'],['3d','Harness'],['installed','Installed'],['xray','X-ray'],['both','Both views']]){
    const button=node('button',null,label);
    button.type='button';
    button.dataset.architectMode=value;
    button.addEventListener('click',()=>{
      mode=value;
      sync();
    });
    buttons.set(value,button);
    tools.append(button);
  }
  card.querySelector('.circuit-title').after(tools);
  const views=node('div','architect-views');
  diagram.before(views);
  views.append(diagram);
  const panel=node('section','architect-panel');
  panel.hidden=true;
  panel.setAttribute('aria-label','Interactive wiring harness');
  const stage=node('div','architect-stage');
  const canvas=node('canvas');
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Drag or use arrow keys to rotate. Use plus and minus to zoom. Home resets the view.');
  stage.append(canvas);

  const controls=node('div','architect-controls');
  for(const [action,label] of [['in','Zoom in'],['out','Zoom out'],['reset','Reset view']]){
    const button=node('button',null,label);
    button.type='button';
    button.addEventListener('click',()=>{
      if(action==='reset')viewer?.reset();
      else viewer?.zoom(action==='in'?.85:1.18);
    });
    controls.append(button);
  }
  const status=node('p','architect-status');
  status.setAttribute('role','status');
  const caption=node('p','architect-caption');
  const label=node('label','architect-inspect-label','Inspect component');
  const focus=node('select');
  for(const [id,title] of [['all','Complete harness'],...Object.entries(focusParts).map(([id,[title]])=>[id,title])]){
    const option=node('option',null,title);
    option.value=id;
    focus.append(option);
  }
  label.append(focus);
  const details=node('dl','architect-products');
  const guide=link('Installation and fitment guide','/luthier-hub/les-paul-installation/');
  guide.className='architect-guide';
  focus.addEventListener('change',()=>{
    viewer?.setFocus(focus.value);
    describe();
  });
  panel.append(stage,controls,status,caption,label,details,guide);
  views.append(panel);

  function read(){
    const raw=Object.fromEntries(Object.keys(defaults).map(key=>[key,form.elements.namedItem(key)?.value??defaults[key]]));
    kit=resolveLesPaulKit(raw);
    const state=kit.configuration;
    let drawing={};
    try{drawing=readGeneratorURL(location.search).state;}catch{}
    const circuit=circuitForKit(state,drawing);
    const svg=document.querySelector('#live-diagram');
    const rendered=new Map([...svg.querySelectorAll('[data-wire]')].map(n=>[n.dataset.wire,n.querySelector('title')?.textContent]));
    for(const edge of circuit.connections){
      if(rendered.get(edge.id)!==edge.from+' → '+edge.to)throw Error('This saved circuit is available in the 2D diagram.');
    }
    const known=new Set(circuit.components.map(part=>part.id));
    if([...svg.querySelectorAll('[data-component]')].some(n=>!known.has(n.dataset.component)))throw Error('Additional switching hardware is available in the 2D diagram.');
    const product=role=>publicProduct(kit.components.find(item=>item.role===role)?.component);
    return visualSelection(circuit,{bleed:state.bleed,pot:product('potentiometers'),neckCap:product('neckToneCapacitor'),bridgeCap:product('bridgeToneCapacitor')});
  }
  function describe(){
    details.replaceChildren();
    if(!kit)return;
    const render=(label,value)=>{
      if(!value)return;
      const row=node('div');
      const description=node('dd');
      description.append(value instanceof Node?value:document.createTextNode(String(value)));
      row.append(node('dt',null,label),description);
      details.append(row);
    };
    if(focus.value==='all'){
      render('Controls',kit.specification.pots);
      render('Neck tone',kit.specification.neck);
      render('Bridge tone',kit.specification.bridge);
      render('Shaft',kit.specification.shaft);
      return;
    }
    const [title,role,purpose]=focusParts[focus.value];
    const part=kit.components.find(item=>item.role===role);
    render(title,part?.name||'Catalogue details unavailable');
    render('Purpose',purpose);
    const record=lesPaul.productRecords?.find(record=>record.id===part?.componentId);
    const product=record?storefrontProduct(record):null;
    if(product){
      const facts=[...productDetails(product,[]),...physicalRows(product)];
      for(const fact of facts.filter(({label})=>['Manufacturer','Resistance','Taper','Type','Value','Capacitance','Shaft','Voltage rating','Body diameter','Body length','Threaded bushing length','Threaded bushing diameter','Shaft length','Shaft type','Knob fit'].includes(label))){
        render(fact.label,fact.value);
      }
      if(eligibleProduct(product))render('Product',link('View component details',productURL(product.id)));
    }
    if(part?.stockState==='out-of-stock')render('Availability','Temporarily unavailable');
    if(part?.stockState==='not-eligible')render('Availability','Incompatible with this kit');
    if(role==='potentiometers')render('Fitment','Measure top thickness, usable thread and knob fit on your guitar.');
    const asset=role==='potentiometers'?selection?.pot:selection?.capacitors[role==='neckToneCapacitor'?'neckCap':'bridgeCap'];
    if(asset?.note)render('3D model',asset.note);
  }
  function refresh(){
    unavailable='';
    try{selection=read();}
    catch(error){selection=null;unavailable=error.message;}
    const nextKey=selection?JSON.stringify(selection):'';
    if(nextKey!==selectedKey){updateGeneration++;attemptKey='';}
    selectedKey=nextKey;
    describe();
    sync();
    updateViewer();
  }
  function updateViewer(){
    if(!viewer||!selection||!visible||mode==='2d'||document.hidden||selectedKey===renderedKey||selectedKey===attemptKey)return;
    const submittedKey=selectedKey;
    attemptKey=submittedKey;
    const generation=++updateGeneration;
    viewer.update(selection).then(()=>{
      if(generation===updateGeneration){renderedKey=submittedKey;attemptKey='';sync();}
    }).catch(()=>{
      if(generation===updateGeneration){
        attemptKey='';
        unavailable='The selected specimen could not be displayed. Continue with the 2D diagram.';
        sync();
      }
    });
  }
  async function start(){
    if(viewer||pending||!selection||rendererFailed)return;
    status.textContent='Loading 3D…';
    pending=Promise.all([
      import('./viewer.bundle.mjs?v=117'),
      fetch(publicBackendConfig.url+'/rest/v1/rpc/specimen115b_public',{
        method:'POST',headers:{apikey:publicBackendConfig.publishableKey,'Content-Type':'application/json'},
        body:'{}',credentials:'omit',signal:AbortSignal.timeout(5000)
      }).then(async r=>{if(r.ok)setRuntimeAssociations(await r.json());}).catch(()=>{})
    ]).then(async([{createViewer}])=>{
      viewer=await createViewer(canvas,{onError:()=>{
        rendererFailed=true;
        sync();
      }});
      viewer.setFocus(focus.value);
      refresh();
    }).catch(()=>{
      rendererFailed=true;
      sync();
    }).finally(()=>pending=null);
  }
  function sync(){
    const failure=rendererFailed?'3D is unavailable on this device. Continue with the 2D diagram.':unavailable;
    const in3D=mode!=='2d';
    const showDiagram=mode==='2d'||mode==='both'||!!failure;
    views.dataset.mode=mode;
    diagram.hidden=!showDiagram;
    for(const tool of diagramTools)tool.hidden=!showDiagram;
    for(const [value,button] of buttons)button.setAttribute('aria-pressed',String(value===mode));
    panel.hidden=!in3D;
    stage.hidden=!!failure;
    const showingNewSelection=viewer&&selectedKey!==renderedKey;
    canvas.style.visibility=showingNewSelection?'hidden':'';
    controls.hidden=!!failure;
    const installed=mode==='installed'||mode==='xray';
    caption.textContent=installed
      ? 'Illustrative Les Paul-style cavity. Mounting face and shaft protrusion use representative specimens. The thick ring marks the selector area and the thin ring marks the jack area. Verify your guitar’s fit and use the 2D diagram for external connections.'
      : 'Representative component shapes. Use the 2D diagram for installation connections, the selector and the output jack.';
    status.textContent=failure||(!viewer||showingNewSelection?'Loading 3D…':selection?.topology.incomplete?
      'See the 2D diagram for the selected treble-bleed circuit.':'');
    const active=in3D&&visible&&!document.hidden&&!failure&&!showingNewSelection;
    viewer?.setView(installed?mode:'harness');
    viewer?.setVisible(active);
    if(in3D&&visible&&!document.hidden&&!failure&&!viewer)start();
    if(mode!=='2d'&&document.querySelector('#kit-installation-guide')?.hasAttribute('href')){
      guide.href=document.querySelector('#kit-installation-guide').href;
    }
  }
  new MutationObserver(refresh).observe(diagramMount,{childList:true});
  new IntersectionObserver(entries=>{
    visible=entries.some(entry=>entry.isIntersecting);
    sync();
    if(visible)updateViewer();
  },{rootMargin:'100px'}).observe(views);
  document.addEventListener('visibilitychange',()=>{sync();updateViewer();});
  compact.addEventListener('change',()=>{
    if(compact.matches&&mode==='both')mode='3d';
    sync();
  });
  for(const button of buttons.values())button.addEventListener('click',updateViewer);
  refresh();
}

if(form&&card&&diagram&&diagramMount){
  function ready(){
    if(!form.elements.namedItem('wiring')||!document.querySelector('#live-diagram'))return;
    boot.disconnect();
    mount();
  }
  const boot=new MutationObserver(ready);
  boot.observe(form,{childList:true,subtree:true});
  boot.observe(diagramMount,{childList:true});
  ready();
}

