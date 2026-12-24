// Read-only projection of the resolved kit. All edits still go through the
// native form, including the mixed-pair selects and the 50s bleed lockout.
import {assemblyArt, centres, channels} from './assembly-art.mjs?v=forge2';
import {toneCaps,lesPaul,configurationFromURL} from './config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {projectFromCircuit,projectURL} from '../electronics/state/project.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {projectKitHandoff,reconcileKitProject} from '../knowledge/kit-project.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {trebleBleed} from '../electronics/networks/treble-bleed.mjs?build=sentinel77a-c1';
import {makeInstrumentCircuit} from '../electronics/instrument/circuit.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {applyCircuitAnalysis} from '../electronics/state/circuit-state.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {makeCircuit} from '../wiring-generator/model.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

// A generic diagram can depict a class of components. Only offer a model
// when both the electrical values and the return configuration survive.
export function forgeProject(project, state) {
  const next = reconcileKitProject(project, state);
  const values = next.electronics, config = values.configuration;
  const caps = toneCaps(state);
  if (!config || config.wiring !== state.wiring ||
      Object.keys(channels).some(ch=>Number(caps[ch].value)!==Number(config[ch+'Cap']))) return null;
  if (state.bleed!=='none') {
    const bleed = lesPaul.bleed[state.bleed].component?.specification;
    const network = trebleBleed(config.bleed);
    const compact = value=>String(value||'').replace(/\s/g,'').toLowerCase();
    if (!bleed || !network.capacitor || compact(bleed.Capacitor)!==compact(network.capacitor) ||
        /series/i.test(bleed.Topology||'') ||
        compact(bleed.Resistor?.split(',')[0])!==compact(network.resistor)) return null;
  } else if (config.bleed!=='none') return null;
  const circuit = values.instrument ? makeInstrumentCircuit(values.instrument) :
    applyCircuitAnalysis(makeCircuit(config), values);
  const back = projectKitHandoff(circuit, next);
  if (!back.url) return null;
  const restored = configurationFromURL(new URL(back.url,'https://example.org').search);
  return restored && Object.keys(state).every(k=>restored[k]===state[k]) ? next : null;
}

function forgeLink(root,source) {
  const link = root.querySelector('a'), note = root.querySelector('p');
  let base = source;
  return (state,circuit)=>{
    let href = null;
    try {
      base ??= projectFromCircuit(circuit);
      const project = forgeProject(base, state);
      if (project) href = projectURL('/circuit-forge/?mode=guitar', project);
    } catch { /* An unavailable model must never interrupt configuration. */ }
    link.hidden = false;
    if (href) {
      link.href = href;
      link.textContent = source ? 'Return to project in Signal Forge →' : 'Open in Signal Forge →';
      note.textContent = source ? 'Your controls and load settings carry over with these parts.' :
        'Explore the circuit. Keep this tab open to bring your parts back.';
      return;
    }
    note.textContent = 'Signal Forge cannot model this exact configuration.';
    link.removeAttribute('href');
    if (source) {
      try {
        link.href = projectURL('/circuit-forge/?mode=guitar',source);
        link.textContent = 'Return to original project →';
        return;
      } catch { /* No supported return path. */ }
    }
    link.hidden = true;
  };
}

export function mountAssembly(form,source) {
  const section = document.querySelector('#kit-assembly');
  const aside = document.querySelector('.kit-aside');
  const find = selector=>section.querySelector(selector);
  const open = document.querySelector('#show-assembly');
  const stage = find('.lp-stage'), art = find('.lp-art');
  const desktop = matchMedia('(min-width:960px)');
  const updateLink = forgeLink(find('#kit-project-context'),source);
  const controls = new Map();
  let current, circuit, selected = 'wiring', topology;
  function position() {
    if (desktop.matches) aside.prepend(section);
    else form.before(section);
  }
  position();
  desktop.addEventListener('change',position);
  open.addEventListener('click',()=>{
    if (desktop.matches) aside.scrollTop = 0;
    const panel = desktop.matches ? aside : section;
    panel.scrollIntoView({block:'start',behavior:'instant'});
    (controls.get(selected)?.button||find('[data-inspect=wiring]')).focus({preventScroll:true});
  });

  function register(key,button,group,title,role) {
    controls.set(key,{button,group,title,role});
    button.dataset.inspect = key;
    button.addEventListener('click',()=>inspect(key));
  }
  register('wiring',find('[data-inspect=wiring]'),'wiring','Wiring style');
  for (const [ch,y] of Object.entries(channels)) {
    for (const [part,x] of Object.entries(centres)) {
      const cap = part==='Cap';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = cap ? 'lp-spot lp-cap' : 'lp-spot';
      button.style.left = x/690*100+'%';
      button.style.top = (y+(cap?10:0))/398*100+'%';
      const title = (ch==='neck'?'Neck ':'Bridge ')+(cap?'capacitor':part.toLowerCase());
      register(ch+part,button,cap?'caps':'pots',title,cap?ch+'ToneCapacitor':'potentiometers');
      stage.append(button);
    }
  }
  register('shaft',find('[data-inspect=shaft]'),'shaft','Shaft length','potentiometers');
  register('bleed',find('[data-inspect=bleed]'),'bleed','Treble bleed','trebleBleeds');

  function inspect(key) {
    selected = key;
    const entry = controls.get(key), {specification:s, configuration:state} = current;
    for (const [id,{button}] of controls) button.setAttribute('aria-pressed', String(id===key));
    const item = current.components.find(part=>part.role===entry.role);
    const description = {
      wiring: state.wiring==='50s' ? 'The tone capacitor connects to the volume output.' :
        state.wiring==='60s' ? 'The tone capacitor connects to the volume input. The tone wiper is grounded.' :
          'The tone capacitor connects the volume input to the tone wiper.',
      shaft: s.shaft+' · Check the mounting thickness and knob fit.',
      bleed: state.wiring==='50s' ? 'Choose 60s or Modern wiring to add a treble bleed.' : s.bleed
    }[key] || item?.name;
    const stock = item?.stockState==='out-of-stock' ? ' · Out of stock' :
      item?.stockState==='not-eligible' ? ' · Unavailable' : '';
    find('.lp-title').textContent = key==='wiring' ? s.wiring : entry.title;
    find('.lp-description').textContent = description+stock;
    find('.lp-edit').textContent = ({
      wiring:'Edit wiring', pots:'Edit pots', caps:'Edit capacitors', shaft:'Edit shaft',
      bleed: state.wiring==='50s' ? 'Edit wiring' : 'Edit bleed'
    })[entry.group]+' →';
  }
  find('.lp-edit').addEventListener('click',()=>{
    const state = current.configuration;
    const group = selected==='bleed' && state.wiring==='50s' ? 'wiring' : controls.get(selected).group;
    const details = form.querySelector(`details[data-option="${group}"]`);
    details.open = true;
    const choice = group==='caps' && state.caps==='mixed' ?
      form.elements.namedItem(selected) : details.querySelector('input:checked:not(:disabled)');
    const target = choice || details.querySelector('summary');
    target.focus({preventScroll:true});
    (target.closest('label')||target).scrollIntoView({block:'center',behavior:'instant'});
  });

  function update(resolved,model,changed) {
    current = resolved;
    circuit = model;
    const {configuration:state,specification:s} = resolved;
    const values = toneCaps(state);
    const pot = resolved.components.find(part=>part.role==='potentiometers');
    const next = [state.wiring,state.bleed].join('/');
    if (next!==topology) {
      // Illustration markup uses fixed geometry only. Catalogue data is text.
      art.innerHTML = assemblyArt(circuit);
      topology = next;
    }
    for (const label of art.querySelectorAll('[data-resistance]')) {
      const resistance = pot?.component?.specification?.Resistance;
      label.textContent = resistance?.length<=7 ? resistance : '';
    }
    for (const ch of Object.keys(channels))
      find('[data-cap='+ch+']').textContent = values[ch].componentId ? values[ch].value+' µF' : '—';
    for (const {button,role,title} of controls.values()) {
      if (!button.classList.contains('lp-spot')) continue;
      const item = resolved.components.find(part=>part.role===role);
      button.setAttribute('aria-label', 'Inspect '+title.toLowerCase()+' · '+item.name);
    }
    find('[data-inspect=shaft]').textContent = s.shaft;
    find('[data-inspect=bleed]').textContent = state.bleed==='none'?'No bleed':'Bleed × 2';
    find('[data-inspect=wiring]').textContent = s.wiring;
    const id = {caps:'neckCap',pots:'neckVolume',matching:'neckVolume',reset:'wiring'}[changed] || changed;
    inspect(controls.has(id)?id:selected);
    updateLink(state, circuit);
  }
  return {update, updateModel:state=>updateLink(state,circuit)};
}
