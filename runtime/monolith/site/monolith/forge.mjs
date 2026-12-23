// The wiring generator builds the five diagrams offline. Only the response
// engine and the selected controls need to run in a visitor's browser.
import {frequencyResponse} from '../electronics/response/engine.mjs?build=sentinel77a-c1';
import {fractionFromFrequency,inspectResponse} from '../electronics/response/analysis.mjs?build=sentinel77a-c1';
import {updatePotIndicators} from '../electronics/presentation/pot-indicators.mjs?v=118';

export function responseFor(scene,{volume,tone}) {
  const state = {...scene.params,volume,tonePosition:tone};
  const fitted = state.type !== 'none';
  const baseline = fitted ? {...state,type:'none'} : {...state,tonePosition:10};
  return {fitted,points:frequencyResponse(state,241),reference:frequencyResponse(baseline,241)};
}
export function labPath(scene,controls) {
  const state = structuredClone(scene.state);
  state.controlPositions.neck = controls;
  return '/circuit-forge/?'+new URLSearchParams({sf:JSON.stringify(state),mode:'signal'});
}

const parts = {
  neckPickup:['Pickup','Neck humbucker','The neck pickup feeds lug 3 on the volume pot. The tone circuit branches off at that same connection.','hot',[0,91,330,355]],
  neckVolume:['Volume','Volume pot · Lug 2 · Wiper','The middle lug sends the adjusted signal to the selector. A treble bleed connects lugs 3 and 2, giving high frequencies another path.','lug2',[279,27,730,477]],
  neckTone:['Tone','Tone pot · Lug 2 · Wiper','The 0.022 µF capacitor and tone pot form a path to ground. Turn the tone down and more high frequencies take that path.','lug2',[551,157,457,355]],
  selector:['Selector','Selector · Neck contact','The switch connects the neck volume control to the output jack. In this position the bridge pickup is disconnected.','neck',[986,326,341,379]],
  jack:['Jack','Output jack · Tip','The signal reaches the tip of the jack. The sleeve connects to ground, completing the return path through the cable.','tip',[985,846,342,360]]
};
const modes = {
  trace:['Follow the','signal.','Inspect the volume pot'],
  inspect:['Inside the','circuit.','Compare the response'],
  compare:['Roll it','back.','Back to the circuit']
};
const potParts = ['neck','bridge'].flatMap(channel=>['volume','tone'].map(role=>({
  id:channel+(role==='volume'?'Volume':'Tone'),role,channel
})));
function node(parent,tag,attrs,text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function chart(get) {
  const svg = node(get('plot'),'svg',{viewBox:'0 0 640 315',role:'img'});
  const x = f => 48 + 564*fractionFromFrequency(f);
  const y = db => 14 + (10 - Math.max(-70,Math.min(10,db)))*3.21;
  const label = (x,y,text,anchor='middle') => node(svg,'text',{x,y,'text-anchor':anchor,fill:'#cfc7bc','font-size':17},text);
  for (const f of [20,50,100,200,500,1000,2000,3000,5000,10000,20000]) {
    node(svg,'line',{x1:x(f),x2:x(f),y1:14,y2:271,stroke:f===3000?'#977044':'#383630'});
    if ([20,100,500,1000,3000,20000].includes(f)) label(x(f),300,f===20000?'20k Hz':f>=1000?f/1000+'k':String(f),f===20000?'end':'middle');
  }
  for (let db=-70;db<=10;db+=10) {
    node(svg,'line',{x1:48,x2:612,y1:y(db),y2:y(db),stroke:db===0?'#80735d':'#383630'});
    if (db%20===0||db===10) label(36,y(db)+6,db===10?'dB':String(db),'end');
  }
  const reference = node(svg,'path',{class:'response-reference',fill:'none',stroke:'#b4b7bd','stroke-width':2.5,'stroke-dasharray':'7 7'});
  const current = node(svg,'path',{class:'response-current',fill:'none',stroke:'#efc783','stroke-width':3.3});
  const point = node(svg,'circle',{cx:x(3000),r:5,fill:'#ffdb95'});
  const d = points => 'M'+points.map(p=>x(p.frequency).toFixed(2)+' '+y(p.current).toFixed(2)).join('L');
  return (scene,controls,premium) => {
    const result = responseFor(scene,controls);
    const {fitted} = result, probe = inspectResponse(result,3000);
    const {volume,tone} = controls;
    current.setAttribute('d',d(result.points));
    reference.setAttribute('d',d(result.reference));
    point.setAttribute('cy',y(probe.current));
    point.setAttribute('visibility',probe.current < -70?'hidden':'visible');
    const sign = probe.delta>=.05?'+':probe.delta<=-.05?'−':'';
    const difference = !volume?'Muted':probe.clipped?'Below range':sign+Math.abs(probe.delta).toFixed(1)+' dB';
    get('delta').textContent = difference;
    get('comparison').textContent = !volume?'At volume zero there is no output.':!fitted?'Compared with tone at ten at this volume.':
      volume===10?'At full volume the two curves coincide.':'Compared with the same settings without a treble bleed.';
    get('current').textContent = fitted?'With treble bleed':'Tone '+tone;
    get('reference').textContent = fitted?'Without treble bleed':'Tone 10';
    svg.setAttribute('aria-label','Modelled difference at 3 kHz. '+difference+'. '+get('comparison').textContent);
    get('story').textContent = fitted?'Compare the signal with and without a treble bleed as you roll the volume down. Turn it back up to ten to see the curves meet.':
      'Change the tone and compare it with the same circuit at ten. Choose a treble bleed below to compare its effect instead.';
    get('caption').textContent = 'Modelled voltage at the jack relative to the pickup source. Display floor −70 dB.'+
      (premium?' The Premium and Duncan circuits share the same nominal response.':'');
  };
}

function draw(host,scene) {
  const svg = new DOMParser().parseFromString(scene.svg,'image/svg+xml').documentElement;
  if (svg.localName!=='svg'||svg.dataset.circuitState!=='les-paul:modern:neck') throw Error('Missing neck diagram');
  svg.setAttribute('viewBox','0 0 1320 1190');
  for (const group of svg.querySelectorAll('[data-wire],[data-crossing-wire]')) {
    const id = group.dataset.wire || group.dataset.crossingWire;
    if (!['neckHot','neckOutput','toggleJoin','jackSignal'].includes(id)) continue;
    group.classList.add('hot');
    const path = group.querySelector('.wire-line') || group.querySelector('path');
    if (path) node(group,'path',{class:'sf-travel',d:path.getAttribute('d'),'aria-hidden':'true'});
  }
  for (const part of svg.querySelectorAll('[data-component],[data-terminal]')) {
    let id = part.dataset.component || part.dataset.terminal.split('.')[0];
    if (id==='neckCap') id='neckTone';
    if (id.startsWith('neckBleed')) id='neckVolume';
    if (Object.hasOwn(parts,id)) part.dataset.inspect=id;
  }
  node(svg,'circle',{class:'sf-focus',r:14,'aria-hidden':'true'});
  host.replaceChildren(svg);
  return svg;
}

export async function init(section) {
  const get = key=>section.querySelector('[data-'+key+']');
  const response = await fetch(new URL('./forge-scenes.json',import.meta.url));
  if (!response.ok) throw Error('Circuit study unavailable');
  const scenes = await response.json();
  const volume=get('volume'), tone=get('tone'), bleed=get('bleed'), motion=get('motion'), lab=get('lab');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const views = [...section.querySelectorAll('[data-forge-view]')];
  const graph = chart(get);
  const fallback = get('story').textContent;
  let view='trace', focus='neckVolume', key, svg, paused=false, visible=true, animation;
  for (const [id,scene] of Object.entries(scenes)) bleed.add(new Option(scene.label,id));
  for (const [id,[label]] of Object.entries(parts)) {
    const button=document.createElement('button');
    button.type='button';
    button.dataset.partId=id;
    button.textContent=label;
    button.addEventListener('click',()=>show('inspect',id));
    get('parts').appendChild(button);
  }
  function camera(instant=false) {
    cancelAnimationFrame(animation);
    const inspect = view==='inspect';
    const [,,,lug,box]=parts[focus];
    const terminal = svg.querySelector('[data-terminal="'+focus+'.'+lug+'"]');
    const ring = svg.querySelector('.sf-focus');
    for (const k of ['cx','cy']) ring.setAttribute(k,terminal.getAttribute(k));
    ring.setAttribute('visibility',inspect?'visible':'hidden');
    const from=svg.getAttribute('viewBox').split(' ').map(Number),to=inspect?box:[0,0,1320,1190];
    function frame(now) {
      const u = instant||reduced.matches?1:Math.min(1,Math.max(0,(now-start)/560));
      const bounds=to.map((value,i)=>from[i]+(value-from[i])*u*u*(3-2*u));
      svg.setAttribute('viewBox',bounds.join(' '));
      svg.style.setProperty('--sf-aspect',String(bounds[2]/bounds[3]));
      if (u<1) animation=requestAnimationFrame(frame);
    }
    const start=performance.now();
    frame(start);
  }
  function trace() {
    const silent=volume.valueAsNumber===0;
    section.dataset.playing=String(visible&&!paused&&!silent&&!reduced.matches&&view!=='compare');
    motion.hidden=reduced.matches||view==='compare'||silent;
    motion.textContent=paused?'Play trace':'Pause trace';
    motion.setAttribute('aria-pressed',String(paused));
    if (view==='trace') get('caption').textContent=silent?'Volume is at zero. Turn it up to trace the route.':'The gold line follows the selected pickup to the jack.';
  }
  function update() {
    try {
      const controls={volume:volume.valueAsNumber,tone:tone.valueAsNumber};
      const scene=scenes[bleed.value];
      if (key!==bleed.value) {
        svg=draw(get('diagram'),scene);
        key=bleed.value;
        camera(true);
      }
      for (const input of [volume,tone]) {
        input.style.setProperty('--filled',input.valueAsNumber*10+'%');
        input.setAttribute('aria-valuetext',input.value+' out of 10');
      }
      get('volume-level').textContent=volume.value;
      get('level').textContent=tone.value;
      updatePotIndicators(svg,{components:potParts,state:{controlPositions:{...scene.state.controlPositions,neck:controls}}});
      lab.setAttribute('href',labPath(scene,controls));
      if (view==='inspect' && focus==='neckVolume') {
        get('story').textContent=scene.params.type==='none'
          ? 'The middle lug sends the signal to the selector. With no treble bleed fitted, try rolling back the volume and compare the response.'
          : parts.neckVolume[2];
      }
      if (view==='compare') graph(scene,controls,key==='premium');
      trace();
      section.dataset.response='ready';
    } catch (error) {
      section.dataset.response='unavailable';
      lab.setAttribute('href','/circuit-forge/?mode=signal');
      get('story').textContent=fallback;
      get('caption').textContent='Open Signal Lab to explore the circuit.';
      console.warn('Signal Forge study unavailable',error.message);
    }
  }
  function show(next,id='neckVolume') {
    focus=id;
    view=section.dataset.view=next;
    const [first,second,action]=modes[view];
    const em=document.createElement('em');
    em.textContent=second;
    section.querySelector('h2').replaceChildren(first,document.createElement('br'),' ',em);
    for (const b of views) b.setAttribute('aria-pressed',String(b.dataset.forgeView===view));
    for (const b of get('parts').children) b.setAttribute('aria-pressed',String(b.dataset.partId===focus));
    get('parts').hidden=view!=='inspect';
    get('graph').hidden=view!=='compare';
    get('diagram').hidden=view==='compare';
    get('forge-next').textContent=action;
    if (view==='inspect') {
      get('story').textContent=parts[focus][2];
      get('caption').textContent=parts[focus][1];
    } else if (view==='trace') {
      get('story').textContent='Follow the neck pickup through the volume pot and selector to the output jack. Choose a part along the path to see its connections.';
    }
    if (svg) camera(view==='compare');
    update();
  }
  function reset() {
    volume.value=volume.defaultValue;
    tone.value=tone.defaultValue;
    bleed.value='duncan';
    update();
  }
  for (const b of views) b.addEventListener('click',()=>show(b.dataset.forgeView));
  get('diagram').addEventListener('click',event=>{
    const id=event.target.closest('[data-inspect]')?.dataset.inspect;
    if (id) show('inspect',id);
  });
  get('forge-next').addEventListener('click',()=>{
    show(view==='trace'?'inspect':view==='inspect'?'compare':'trace');
    if (matchMedia('(max-width:990px)').matches) section.scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
  });
  get('reset-tone').addEventListener('click',reset);
  for (const el of [tone,volume]) el.addEventListener('input',update);
  bleed.addEventListener('change',update);
  motion.addEventListener('click',()=>{paused=!paused;trace();});
  reduced.addEventListener('change',trace);
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;trace();});
    observer.observe(section);
  }
  bleed.value='duncan';
  show('trace');
}
