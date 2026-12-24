// This plate illustrates one branch of the production wiring graph. The circuit,
// model, part values and Forge handoff all share the same validated state.
import {normaliseCircuitState, applyCircuitAnalysis, circuitStateURL} from '../electronics/state/circuit-state.mjs?build=sentinel77a-c1';
import {makeCircuit} from '../wiring-generator/model.mjs?build=sentinel77a-c1';
import {modelFor, level} from '../circuit-forge/architect-830ca0e6a1bc7aa7/analysis.mjs';
import {deploymentPath} from '../deployment.mjs?build=sentinel77a-c1';

const studies = {
  modern: {}, '50s': {wiring:'50s'}, '60s': {wiring:'60s'},
  pots: {pot:250, volume:10}, caps: {cap:'0.047', tone:2}, bleed: {bleed:'duncan', volume:6}
};
const choices = {wiring:'modern', pot:500, cap:'0.022', bleed:'none', volume:7, tone:10};

const ohms = v => v === 1000 ? '1 MΩ' : v + ' kΩ';
const db = v => Math.abs(v) < .05 ? '0.0 dB' : (v > 0 ? '+' : '') + v.toFixed(1) + ' dB';
function reading(report) {
  const state = report.channels?.neck;
  if (!state) return 'Connections only. The voltage model is unavailable for this setting.';
  if (!state.volume) return 'Volume at zero grounds the output. Turn it up to see modelled voltage transfer.';
  const bleed = state.type !== 'none';
  const baseline = bleed ? {...state,type:'none'} : {...state,volume:10};
  const comparison = {...report,channels:{neck:baseline}};
  const vs = bleed ? 'without bleed' : 'at volume 10';
  return 'Model at 4 kHz · ' + db(level(report,4000)) + ' relative to source. ' + db(level(comparison,4000)) + ' ' + vs + '.';
}

export function experiment(settings = {}) {
  const {wiring, pot, cap, bleed, volume, tone} = {...choices, ...settings};
  const state = normaliseCircuitState({
    configuration: {position:'neck', wiring, neckCap:cap, bleed},
    controlPositions: {neck:{volume, tone}},
    responseAssumptions: {channels:{neck:{volumePot:pot}}}
  });
  const circuit = applyCircuitAnalysis(makeCircuit(state.configuration),state);
  const report = modelFor(circuit);
  const lead = id => circuit.connections.find(w => w.id === 'neck' + id);
  const part = id => circuit.components.find(p => p.id === 'neck' + id);
  const lug = end => Number(end.split('.lug')[1]);
  const feed = lug(lead('ToneFeed').from);
  const input = lug(lead('ToneCap').to);
  const ground = lug(lead('ToneGround').from);
  const nf = Math.round(Number.parseFloat(part('Cap').value) * 1000);
  const bypass = part('BleedCap')?.value;
  const resistor = part('BleedResistor')?.value;
  const source = feed === 3 ? 'input' : 'wiper';
  const label = wiring === 'modern' ? 'Modern' : wiring;
  const trace = `Volume ${feed} → ${nf} nF → Tone ${input}`;
  const explain = `${label} wiring taps the volume ${source}. Tone lug ${ground} goes to the case.`;
  const branch = feed === 2
    ? 'The wiper feeds both the selector and the tone branch. Turning down the volume changes the signal reaching the tone control.'
    : 'The pickup feeds the tone branch directly. Modern and 60s layouts swap the two active tone terminals while keeping the volume input as the feed.';
  const bleedNote = bypass
    ? ` The teal bypass bridges volume lugs 3 and 2 with ${bypass}${resistor ? ' and ' + resistor + ' in parallel' : ''}. At full volume those lugs are at the same potential.`
    : ' Add a treble bleed to bridge volume lugs 3 and 2.';
  const model = report.ok
    ? `Illustrative neck humbucker, ${report.channels.neck.pickupR} kΩ, ${report.channels.neck.pickupL} H and ${report.channels.neck.pickupC} pF. Audio pots, ${report.channels.neck.cableC} pF cable and ${report.channels.neck.loadR} MΩ input. The reading compares electrical voltage, without modelling perceived loudness.`
    : 'Check the physical circuit in Circuit Lab.';
  const href = circuitStateURL('/circuit-forge/', state, {mode:report.ok?'guitar':'physical'});
  return {href, trace, explain, model, branch:branch + bleedNote, measurement:reading(report),
    diagram: {feed, input, ground, nf, pot, bypass, resistor, description:trace + '. ' + explain + bleedNote}};
}

// Co-ordinates are a straight-on rear view, per the Hub terminal convention.
// Only the volume/tone branch is in frame. IN is pickup hot, OUT is selector.
export function plate({feed, input, ground, nf, pot, bypass, resistor, description}) {
  const knob = (x, title, value) => `
    <g transform="translate(${x} 98)">
      <circle r="82" fill="none" stroke="#77694a" stroke-opacity=".38" stroke-dasharray="1.3 4"/>
      <path d="M-78 10H-67M67 10H78M0-80V-66" stroke="#897652"/>
      <rect x="-62" y="31" width="124" height="65" rx="7" fill="#674832" stroke="#29241d" stroke-width="2"/>
      <circle r="71" cy="3" fill="#6a5c46"/>
      <circle r="71" fill="url(#tb-metal)" stroke="#433b30" stroke-width="2"/>
      <circle r="64" fill="none" stroke="#776c59" stroke-width="2"/>
      <circle r="60" fill="none" stroke="#fffae9" stroke-width="1.8"/>
      <g fill="#312d24" font-family="monospace" font-weight="bold">
        <text y="-9" font-size="21">${title}</text><text y="16" font-size="20">${value}</text>
      </g>
      <g fill="#5d5647" stroke="#e7dcc1"><rect x="-19" y="-56" width="38" height="10" rx="2"/><rect x="-19" y="45" width="38" height="10" rx="2"/></g>
      ${[-48,0,48].map(offset=>`<rect x="${offset-10}" y="74" width="20" height="42" rx="5" stroke="#594b34" stroke-width="2" fill="url(#tb-brass)"/>`).join('')}
    </g>`;
  const terminals = x => [3,2,1].map(lug => {
    const used = x === 145 || lug !== 3;
    return `<g transform="translate(${x + (2-lug)*48} 205)">
      <circle r="16" fill="${used ? '#28251f' : '#ece1c9'}" stroke="#c89d56" stroke-width="3"/>
      <text y="7" font-size="21" font-weight="bold" fill="${used ? '#fff6de' : '#574c38'}">${lug}</text></g>`;
  }).join('');
  const origin = feed === 2 ? 175 : 97, destination = 430 + (2-input)*48;
  const earth = 430 + (2-ground)*48;
  const route = `${feed === 2 ? 'M145 205L175 235' : 'M97 205'}V272Q${origin} 286 ${origin+14} 286H${destination-14}Q${destination} 286 ${destination} 272V205`;
  const gnd = `M195 60Q288 22 380 60M193 205V141M${earth} 205V141`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 575 327" text-anchor="middle" font-family="monospace" role="img" aria-label="${description}">
    <defs>
      <linearGradient id="tb-metal" x1="0" y1="0" x2="1" y2=".35">
        <stop stop-color="#938b79"/><stop offset=".25" stop-color="#fff9e8"/><stop offset=".55" stop-color="#c3b8a1"/><stop offset=".82" stop-color="#f8eed3"/><stop offset="1" stop-color="#a89d87"/>
      </linearGradient>
      <linearGradient id="tb-brass"><stop stop-color="#a37638"/><stop offset=".5" stop-color="#f6db9e"/><stop offset="1" stop-color="#98723b"/></linearGradient>
      <linearGradient id="tb-copper" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#713715"/><stop offset=".23" stop-color="#b45f22"/><stop offset=".75" stop-color="#8b370d"/><stop offset="1" stop-color="#672505"/></linearGradient>
    </defs>
    ${knob(145,'VOLUME', ohms(pot))}${knob(430,'TONE','500 kΩ')}
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${gnd}" stroke="#423e32" stroke-width="6"/><path d="${gnd}" stroke="#a89b81" stroke-width="2"/>
      <g fill="url(#tb-metal)" stroke="#534b3d" stroke-width="2">
        <circle cx="195" cy="60" r="7"/><circle cx="380" cy="60" r="7"/><circle cx="193" cy="141" r="7"/><circle cx="${earth}" cy="141" r="7"/>
      </g>
      <path d="M22 205H97M145 205V235Q145 249 131 249H22" stroke="#242723" stroke-width="5"/>
      <path d="M59 195L70 205L59 215M34 239L22 249L34 259" stroke="#242723" stroke-width="5"/>
      <path d="${route}" stroke="#fff2d8" stroke-width="13"/><path d="${route}" stroke="#a3470f" stroke-width="7"/>
      ${bypass ? `<rect x="91" y="${resistor ? 141 : 166}" width="60" height="${resistor ? 50 : 25}" rx="4" fill="#dbebde"/><g stroke="#084e51" stroke-width="4">
       <path d="M145 178H230" stroke-width="1.3" stroke-dasharray="4 4"/>
       <text x="288" y="185" fill="#084e51" stroke="none" font-size="20" font-weight="bold">BLEED</text>
       <path d="M97 205V178H115M127 178H145V205M115 170V186M127 170V186"/>
       ${resistor ? '<path d="M97 178V153H145V178"/><rect x="109" y="147" width="24" height="12" fill="#c6e4d9" stroke-width="3"/>' : ''}
       </g>` : ''}
    </g>
    <rect x="231" y="265" width="113" height="42" rx="15" fill="url(#tb-copper)" stroke="#662706" stroke-width="2"/>
    <g font-size="20" fill="#302b21" font-weight="bold">
      <text x="288" y="30">GROUND</text>
      <text x="32" y="191">IN</text><text x="43" y="278">OUT</text>
      <text x="288" y="293" fill="#fffae6">${nf} nF</text>
    </g>
    ${terminals(145)}${terminals(430)}
  </svg>`;
}

export function mountBench(doc) {
  const el = name => doc.getElementById('tb-' + name);
  const root = el('lesson');
  if (!root) return;
  const q = new URLSearchParams(doc.location.search), study = q.get('study');
  const presets = {...choices, ...(Object.hasOwn(studies, study) ? studies[study] : {})};
  // Project names and notes never enter the lesson. Take only the five
  // controls represented on this neck branch, using the form's own ranges.
  if (q.get('source') === 'forge') {
    for (const key of ['pot','cap','bleed']) {
      const v = q.get(key);
      if ([...el(key).options].some(o=>o.value===v)) presets[key]=key==='pot'?Number(v):v;
    }
    for (const key of ['volume','tone']) {
      const v = q.get(key);
      if (v && /^(?:[0-9](?:[.][0-9])?|10(?:[.]0)?)$/.test(v)) presets[key]=Number(v);
    }
  }
  const style = value => root.querySelector('input[name="tb-style"][value="' + value + '"]');
  const partsLink = (kind, label, filter) => {
    const link = el('find-' + kind);
    link.textContent = label + ' ↗';
    link.href = deploymentPath('/components/?category=' + filter);
  };
  let previous;
  function render() {
    const settings = {
      wiring: root.querySelector('input[name="tb-style"]:checked').value,
      pot: Number(el('pot').value), cap: el('cap').value, bleed: el('bleed').value,
      volume: Number(el('volume').value), tone: Number(el('tone').value)
    };
    const result = experiment(settings);
    const changed = JSON.stringify(result.diagram);
    if (previous !== changed) {
      el('drawing').innerHTML = plate(result.diagram);
      for (const name of ['trace','explain','branch','model']) el(name).textContent = result[name];
      partsLink('pot', ohms(settings.pot) + ' pots', 'potentiometers&kohm=' + settings.pot);
      partsLink('cap', result.diagram.nf + ' nF capacitors', 'capacitors&nf=' + result.diagram.nf);
      el('find-bleed').hidden = !result.diagram.bypass;
      if (result.diagram.bypass) partsLink('bleed','Treble bleeds','treble-bleeds&network=' + settings.bleed);
      previous = changed;
    }
    el('v').textContent = settings.volume;
    el('t').textContent = settings.tone;
    el('measure').textContent = result.measurement;
    el('forge').href = result.href;
  }
  function reset() {
    style(presets.wiring).checked = true;
    for (const field of ['volume','tone','pot','cap','bleed']) el(field).value = presets[field];
    render();
  }
  reset();
  root.addEventListener('input', render);
  el('reset').addEventListener('click', reset);
  el('intro').hidden = true;
  root.hidden = false;
}
if (typeof document !== 'undefined') mountBench(document);
