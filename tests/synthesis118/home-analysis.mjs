import {homepageCircuit,demoDefaults,demoBleeds} from '../electronics/presentation/homepage-state.mjs?v=118';
import {conventionalSignalStudy} from '../electronics/presentation/educational-truth.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {updatePotIndicators} from '../electronics/presentation/pot-indicators.mjs?v=118';
import {drawCircuit} from '../wiring-generator/render.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {forgeResponse} from './response.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {createResponseGraph} from './response-view.mjs?v=118';
import {composeResponse} from '../electronics/response/analysis.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {captureCircuitState,circuitStateURL} from '../electronics/state/circuit-state.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

function traceDiagram(svg,circuit) {
  const study=conventionalSignalStudy(circuit);
  const lead=circuit.connections.find(w=>w.from===study.pickup.id+'.hot'&&w.to.startsWith(study.selector.id+'.'));
  const contact=circuit.contacts.find(pair=>pair.includes(lead.to));
  const selectedThrow=contact?.find(ref=>ref!==lead.to);
  const input=circuit.connections.find(w=>w.from===selectedThrow&&w.to===study.volume.id+'.lug3');
  const output=circuit.connections.find(w=>w.from===study.volume.id+'.lug2'&&w.to==='jack.tip');
  const path=[lead.id,input?.id,output?.id];
  for(const id of path){
    const wire=svg.querySelector(`[data-wire="${id}"]`),line=wire?.querySelector('.wire-line');
    if(!line)throw Error('Signal route unavailable.');
    wire.setAttribute('data-home-trace','');
    line.setAttribute('pathLength','1');
  }
  for(const hop of svg.querySelectorAll('[data-crossing-wire]'))if(path.includes(hop.dataset.crossingWire))hop.setAttribute('data-home-trace','');
  svg.querySelector(`[data-component="${study.volume.id}"]`).setAttribute('data-home-inspect','');
  svg.querySelector(`[data-terminal="${study.volume.id}.lug2"]`).setAttribute('data-home-inspect','');
}

export function mountHomepageAnalysis(section,chapterForProgress){
  const mount=section.querySelector('#forge-reveal-circuit');
  const response=section.querySelector('#forge-reveal-response');
  const primary=section.querySelector('.forge-reveal-primary');
  const annotation=section.querySelector('.forge-reveal-inspect');
  annotation.querySelector('span').textContent='MASTER VOLUME / LUG 2';
  annotation.querySelector('strong').textContent='Wiper';
  annotation.querySelector('small').textContent='The wiper sends the volume-controlled signal to output jack TIP.';
  annotation.querySelector('.forge-reveal-inspect-path').textContent='Pickup → Selector → Volume input 3 → Wiper 2 → Output jack TIP';
  response.innerHTML=`
    <div class="forge-reveal-response-context">
      <strong>See what the circuit does.</strong>
      <small>Modern wiring · Neck single coil · Modelled voltage at the jack relative to the pickup source</small>
    </div>
    <div class="home-response-plot"></div>
    <p class="home-response-message" role="status"></p>
    <form class="home-circuit-controls" aria-label="Shape your signal">
      <div class="home-knobs">
        <label>Master volume <output for="home-volume">10</output><input type="range" id="home-volume" name="volume" min="0" max="10" step="0.1" value="10"></label>
        <label>Master tone <output for="home-tone">10</output><input type="range" id="home-tone" name="tone" min="0" max="10" step="0.1" value="10"></label>
      </div>
      <label class="home-bleed">Treble bleed<select name="bleed"></select></label>
      <div class="home-analysis-actions">
        <label><input type="checkbox" name="compare"> Compare without treble bleed</label>
        <button type="reset">Reset circuit</button>
      </div>
    </form>`;
  const plot=response.querySelector('.home-response-plot');
  const form=response.querySelector('form');
  const {volume,tone,bleed,compare}=form.elements;
  const message=response.querySelector('.home-response-message');
  let graph,svg,artwork,frame=0,visible=true,atStage=-1,scrollFrame=0;
  for(const [id,{label}] of Object.entries(demoBleeds))bleed.add(new Option(label,id));
  form.addEventListener('submit',event=>event.preventDefault());

  function render(){
    frame=0;
    if(!visible)return;
    const state={volume:Number(volume.value),tone:Number(tone.value),bleed:bleed.value,compare:compare.checked};
    for(const knob of [volume,tone]){
      const value=Number(knob.value).toLocaleString('en-GB',{maximumFractionDigits:1});
      form.querySelector(`output[for="${knob.id}"]`).textContent=value;
      knob.setAttribute('aria-valuetext',value+' out of 10');
    }
    compare.disabled=state.bleed==='none';
    try{
      const circuit=homepageCircuit(state);
      const currentNetwork=demoBleeds[state.bleed].network;
      if(artwork!==state.bleed){
        const cap=circuit.components.find(part=>part.id==='masterBleedCap');
        if(cap)cap.physicalStyle={prs:'disc',cap:'film',duncan:'film',premium:'orangeDrop'}[state.bleed];
        const drawing=drawCircuit(circuit,{exporting:true,mode:'trace',palette:'editorial',surface:'dark'});
        svg=new DOMParser().parseFromString(drawing,'image/svg+xml').documentElement;
        if(svg.localName!=='svg')throw Error('Circuit artwork unavailable.');
        svg.setAttribute('role','img');
        svg.setAttribute('aria-label','Modern Tele wiring diagram'+(currentNetwork==='none'?'':', with treble bleed across volume input and wiper'));
        traceDiagram(svg,circuit);
        mount.replaceChildren(svg);
        artwork=state.bleed;
      }
      updatePotIndicators(svg,circuit);
      const raw=forgeResponse(circuit,121);
      if(!raw.supported)throw Error(raw.reason);
      const comparing=state.compare&&currentNetwork!=='none';
      const report=composeResponse(raw,{mode:comparing?'ab':'live'});
      if(graph)graph.update(report);
      else{
        graph=createResponseGraph(report,{compact:true,interactive:false,markDifference:false});
        graph.svg.querySelector('.response-current').setAttribute('pathLength','1');
        plot.replaceChildren(graph.svg);
      }
      plot.hidden=false;
      message.textContent=state.volume===0?'Volume 0 · muted. Output is shown at the chart floor.':comparing?'Gold: current circuit · Dashed: same settings without treble bleed.':state.bleed==='premium'?'Orange Drop construction. Same nominal response as Duncan style.':'';
      primary.href=circuitStateURL('/circuit-forge/',captureCircuitState(circuit),{mode:'signal'});
    }catch{
      plot.hidden=true;
      primary.href='/circuit-forge/';
      message.textContent='Live analysis unavailable for these settings.';
    }
  }
  function scheduleRender(){if(!frame&&visible)frame=requestAnimationFrame(render);}
  form.addEventListener('input',scheduleRender);
  form.addEventListener('change',scheduleRender);
  form.addEventListener('reset',scheduleRender);
  section.classList.add('has-circuit','has-live-analysis');
  render();

  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const desktop=matchMedia('(min-width: 901px) and (min-height: 780px)');
  function showStage(next){
    if(atStage===next)return;
    atStage=next;
    section.dataset.stage=String(next);
    response.inert=next!==3;
  }
  function trackScroll(){
    scrollFrame=0;
    if(!visible||!section.classList.contains('is-animated'))return;
    const range=section.offsetHeight-innerHeight;
    showStage(chapterForProgress(range>0?-section.getBoundingClientRect().top/range:1));
  }
  function scheduleScroll(){if(visible&&!scrollFrame)scrollFrame=requestAnimationFrame(trackScroll);}
  function configure(){
    const animate=!motion.matches&&desktop.matches&&'IntersectionObserver' in window;
    section.classList.toggle('is-animated',animate);
    if(animate)trackScroll();else showStage(3);
  }
  if('IntersectionObserver' in window)new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(visible){scheduleScroll();scheduleRender();}
  },{rootMargin:'100px'}).observe(section);
  addEventListener('scroll',scheduleScroll,{passive:true});
  addEventListener('resize',configure);
  motion.addEventListener('change',configure);
  desktop.addEventListener('change',configure);
  configure();
}
