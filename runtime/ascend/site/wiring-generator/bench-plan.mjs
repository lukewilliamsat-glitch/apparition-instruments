// Mechanical tasks are distinct from electrical edges. A customer's statement that
// the control section is prewired does not mark any connection as factory-tested.
import {buildIdentity, buildStages, factoryCompleteConnections, progressKey} from './guided-build.mjs';

export const routes = {
  kit: 'Apparition harness',
  scratch: 'Build from scratch',
  check: 'Check existing wiring'
};
export const selectorTypes = new Set(['toggle', 'blade', 'blade3', 'blade5', 'superswitch']);
export const pickups = new Set(['singlecoil', 'p90', 'humbucker']);
const options = ['switchFitted', 'switchWired', 'jackWired', 'pickupsFitted'];
const settings = prefs => Object.fromEntries(options.map(name => [name, prefs?.[name] === true]));
// The actuator state changes the live contact display, never the installation.
export const benchIdentity = c => c.state.guitar + '|' + buildIdentity({...c,
  components:c.components.map(p => p.type==='dpdt' ?
    {...p,value:p.value?.replace(/^(UP|DOWN)\s*·\s*/,'')} : p)});
export const benchKey = c => progressKey(benchIdentity(c)).replace('-v3-', '-v4-');
export function sessionKey(c, route, prefs) {
  return benchKey(c) + '-' + route + (route === 'kit' ? '-' + Object.values(settings(prefs)).map(Number).join('') : '');
}

export function planBuild(circuit, guide, route, prefs, assembly = null) {
  if (!Object.hasOwn(routes, route)) throw Error('Unknown build route');
  const parts = circuit.components, lookup = new Map(parts.map(p => [p.id,p]));
  const kit = route === 'kit', check = route === 'check', hardware = settings(prefs);
  const selector = parts.find(p => selectorTypes.has(p.type));
  const sockets = parts.filter(p => p.type === 'jack');
  const instruments = parts.filter(p => pickups.has(p.type));
  const twoVolumes = parts.filter(p => p.role === 'volume').length === 2;
  const pairs = instruments.length === 2 ? 'neck and bridge pickups' : 'neck, middle and bridge pickups';
  const split = parts.some(p => p.type === 'dpdt');
  const known = new Set(kit ? factoryCompleteConnections(circuit,guide,assembly) : []);
  const connections = guide.connections.filter(r => !known.has(r.id));
  const stages = [];
  function add(id, label, tip, references, rows = [], verify = check) {
    const entries = rows.length ? rows.map(row => ({id:row.id,row})) : [{id:'@'+id,row:null}];
    stages.push({id,label,tip,verify,entries,references:references.filter(Boolean)});
  }
  const controls = parts.filter(p => p.type === 'pot');
  const volume = controls.find(p => p.role === 'volume');
  const main = twoVolumes ? ['harness'] : [volume?.id,selector?.id];
  const prep = kit
    ? 'Unplug the guitar. Protect the finish and photograph the original wiring. Check that the harness matches this circuit, including the controls and shaft lengths. Stop if the supplied wiring differs.'
    : check
      ? 'Unplug the guitar and photograph the existing wiring. Compare the switch type, control values and pickup leads with this diagram before changing anything.'
      : 'Unplug the guitar. Protect the finish, check the parts and dry-fit the controls. Identify the solder side, switch commons and pickup leads before heating the iron.';
  add('prepare','Bench preparation',prep,main);
  if (kit) {
    const bucket = {earth:[],selector:[],jack:[],pickup:[]};
    for (const row of connections) {
      const [a,b] = [row.from,row.to].map(ref=>lookup.get(ref.split('.')[0]));
      const types = [a.type,b.type];
      if (types.some(t=>pickups.has(t))) bucket.pickup.push(row);
      else if (types.includes('jack')) bucket.jack.push(row);
      else if (types.includes('ground')) bucket.earth.push(row);
      else if (types.some(t=>selectorTypes.has(t))) bucket.selector.push(row);
      // The remaining links are inside the matched, prewired control section.
    }
    add('install','Install the harness in the guitar',
      'Keep the prewired controls together. Feed the shafts through their holes, align the washers and tighten the nuts while supporting each pot. Leave the cavity open and check for clearance.',main);
    if (bucket.earth.length) add('ground','Connect the bridge ground to the harness',
      'Find the wire from the bridge or tailpiece. Use the indicated ground point. Bond any fitted cavity shield as shown. Keep the signal terminals clear of the shielding.',[volume?.id],bucket.earth);
    if (selector && !hardware.switchFitted) add('switch','Install the selector switch',
      'Route the leads without trapping them. Check which position selects the neck, then secure the switch. Identify the terminals on the actual switch before wiring.',[selector.id]);
    if (bucket.selector.length) add('selector',
      (hardware.switchWired ? 'Check the switch connections to ' : 'Connect the switch to ') + (twoVolumes ? 'the neck and bridge volume pots' : 'the master controls'),
      hardware.switchWired ? 'Trace the existing switch leads against the endpoints below. Leave matching joints intact.' :
      selector?.type === 'toggle' ? 'Take each volume output to its own switch input. Join the two output contacts if separate. Check the frame ground.' :
      'Confirm the common and throws for each pole using the actual switch. Follow the functional labels below. Leave matching links intact.',
      [selector?.id,volume?.id],bucket.selector,hardware.switchWired);
    if (bucket.jack.length) {
      const via = bucket.jack.some(row => [row.from,row.to].some(ref => ref.split('.')[0] === selector?.id)) ? 'the switch' : 'the master volume';
      add('output',hardware.jackWired ? 'Check the output jack wiring' : 'Connect '+via+' to the output jack',
        (hardware.jackWired ? 'Trace the fitted wires. ' : 'Route the output pair and secure the jack. ') +
        'Verify tip for signal and sleeve for ground. Insert a plug and check that the contact clears the cavity.',
        [sockets[0]?.id],bucket.jack,hardware.jackWired);
    }
    if (!hardware.pickupsFitted && instruments.length) add('fit','Install the '+pairs,
      'Check the pickup positions and orientation. Guide the leads into the cavity and seat each pickup on its mounts. Leave enough slack for height adjustment.',instruments.map(p=>p.id));
    if (bucket.pickup.length) add('pickups','Wire the '+pairs+(twoVolumes?' to their volume pots':' to the selector and ground'),
      'Identify each lead by function using the pickup maker’s diagram. Follow the signal, return and shield destinations individually.'+
      (split ? ' Keep the split junction accessible for the push/pull.' : ''),
      instruments.map(p=>p.id),bucket.pickup);
  } else {
    for (const stage of buildStages(circuit,guide)) {
      if (!stage.connections.length) continue;
      const [label,tip] = {
        bench:['the control section','Work from the solder side. Check the value and destination of each part, including any treble bleed.'],
        selector:['the selector','Identify each common and throw by function. Switch pin order can vary.'],
        output:['the output jack','Check the contacts with a plug inserted. The tip carries signal and the sleeve is ground.'],
        pickups:['the pickups','Confirm conductor functions with the pickup maker. Keep coil junctions separate from the bare shield.'],
        ground:['the ground path','Follow the bonds between cases, bridge, shield and jack sleeve. Keep stray strands away from the signal terminals.']
      }[stage.id];
      add(stage.id,(check?'Check ':'Wire ')+label,tip,[volume?.id],stage.connections);
    }
  }
  add('meter','Test continuity with a multimeter',
    'Disconnect the amplifier. With a loose lead in the jack, check continuity from the sleeve to the bridge, grounded cases and any shield. With volumes up, check for an unintended short from tip to sleeve. A pickup can show resistance between them.',[sockets[0]?.id,volume?.id]);
  add('final','Final inspection and tests',
    'Check for stray strands, pinched wires and loose hardware. Secure the covers. At low amplifier volume, try every selector position and each control'+(split?', including both push/pull positions':'')+'.',[selector?.id,volume?.id]);
  return {identity:benchIdentity(circuit),route,hardware,stages,entries:stages.flatMap((s,index)=>s.entries.map(e=>({...e,index})))};
}

// Only restore valid task IDs, scoped to this guitar, work method and equipment.
export function restorePlan(plan, saved) {
  const ids = new Set(plan.entries.map(e=>e.id));
  const valid = saved?.version===4 && saved.identity===plan.identity && saved.route===plan.route &&
    (plan.route!=='kit' || JSON.stringify(settings(saved.hardware))===JSON.stringify(plan.hardware));
  const safe = v=>new Set(valid && Array.isArray(v) ? v.filter(id=>ids.has(id)) : []);
  const done = safe(saved?.done), later = safe(saved?.later);
  for (const id of done) later.delete(id);
  return {version:4,identity:plan.identity,route:plan.route,hardware:plan.hardware,
    current:valid && ids.has(saved.current)?saved.current:plan.entries[0].id,
    done:[...done],later:[...later],finished:!!(valid && saved.finished && done.size===ids.size)};
}
export function markTask(plan,state,action,id=state.current) {
  const cursor=plan.entries.findIndex(e=>e.id===id);
  if (cursor<0) throw Error('Unknown checkpoint');
  state.finished=false;
  if (action==='jump') {state.current=id;return;}
  if (action==='back') {state.current=plan.entries[Math.max(cursor-1,0)].id;return;}
  if (!['done','later','toggle'].includes(action)) throw Error('Unknown progress action');
  const last=cursor===plan.entries.length-1;
  if (last && plan.entries.slice(0,-1).some(e=>!state.done.includes(e.id))) return;
  const previous=state.done.includes(id);
  state.done=state.done.filter(x=>x!==id);
  state.later=state.later.filter(x=>x!==id);
  if (action==='later') state.later.push(id);
  else if (action==='done' || !previous) state.done.push(id);
  if (!last && !state.done.includes(id)) state.done=state.done.filter(x=>x!==plan.entries.at(-1).id);
  if (action==='toggle') return;
  if (last) state.finished=state.done.length===plan.entries.length;
  else state.current=plan.entries[cursor+1].id;
}
