// Keep the chart, the readout and the Signal Lab handoff on the same circuit.
const probeHz = 3000;
const curve = 'var(--curve, #dfb977)', reference = 'var(--baseline, #9fa5ab)';
const rail = 'var(--rail, #e5e2db)', axis = 'var(--axis, #bab7ae)';
const db = n => (n <= -.05 ? '−' : n >= .05 ? '+' : '') + Math.abs(n).toFixed(1) + ' dB';

function createPlot(host, xFraction) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 640 320');
  svg.setAttribute('role', 'img');
  svg.setAttribute('width', '100%');
  svg.style.display = 'block';
  const node = (tag, attrs, label, parent = svg) => {
    const el = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (label) el.textContent = label;
    parent.append(el);
    return el;
  };
  // Hold both axes fixed, including the full high-frequency rolloff at tone zero.
  const x = hz => 50 + 557 * xFraction(hz);
  const y = level => 17 + (10 - level) * 3.4;
  const grid = node('g', {stroke: rail, 'stroke-width': 1});
  const labels = node('g', {fill: axis, 'font-family': 'var(--mono, monospace)'});
  const text = (a, b, label, anchor, fill = axis) => node('text', {
    x:a, y:b, 'text-anchor':anchor, 'dominant-baseline':'central', fill
  }, label, labels);
  const tick = (x1, y1, x2, y2, opacity) => node('line', {x1,y1,x2,y2,opacity}, null, grid);
  text(34, y(10), 'dB', 'end');
  for (let level = 0; level >= -70; level -= 10) {
    tick(x(20), y(level), x(20000), y(level), level === 0 ? .32 : .1);
    if (level % 20 === 0) text(34, y(level), String(level).replace('-', '−'), 'end');
  }
  for (const hz of [20,50,100,200,500,1000,2000,probeHz,5000,10000,20000]) {
    tick(x(hz), y(10), x(hz), y(-70), hz === probeHz ? .38 : .12);
    if ([20,100,500,1000,probeHz,10000,20000].includes(hz)) {
      const label = hz >= 1000 ? hz / 1000 + 'k' : String(hz);
      text(x(hz), 308, hz === 20000 ? '20k Hz' : label, 'middle', hz === probeHz ? curve : axis);
    }
  }
  const line = {fill:'none', 'stroke-linecap':'round', 'stroke-linejoin':'round', 'vector-effect':'non-scaling-stroke'};
  const base = node('path',{...line,stroke:reference,'stroke-width':1.5,'stroke-dasharray':'5 6'});
  const live = node('path',{...line,stroke:curve,'stroke-width':2.4});
  const dot = (fill, r, opacity) => node('circle', {cx:x(probeHz),r,fill,opacity});
  const top = dot(reference,4,1), halo = dot(curve,13,.16), focus = dot(curve,5,1);
  const lineData = points => 'M' + points.map(p => x(p.frequency).toFixed(2)+','+y(p.current).toFixed(2)).join('L');
  host.replaceChildren(svg);
  function resize() {
    const scale = 640 / (svg.getBoundingClientRect().width || 640);
    labels.setAttribute('font-size', Math.max(11,Math.min(18,scale*11.5)));
    grid.setAttribute('stroke-width', Math.max(.6,Math.min(1.6,scale)));
  }
  resize();
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(svg);
  return (points, comparison, tone, probe) => {
    if (!base.hasAttribute('d')) base.setAttribute('d',lineData(comparison));
    live.setAttribute('d',lineData(points));
    top.setAttribute('cy', y(probe.reference));
    for (const el of [halo,focus]) el.setAttribute('cy', y(probe.current));
    svg.setAttribute('aria-label', 'Modelled jack voltage relative to the neck pickup source, 20 Hz to 20 kHz. ' +
      'At 3 kHz, tone ' + tone + ' gives ' + db(probe.current) + ' and tone 10 gives ' + db(probe.reference) + '.');
  };
}

export async function init(section) {
  const get = key => section.querySelector('[data-' + key + ']');
  const input = get('tone'), level = get('level'), host = get('plot'), lab = get('lab');
  const note = get('plot-note'), reset = get('reset-tone'), delta = get('delta');
  if (!input || !level || !host || !lab) return;
  const initialLink = lab.getAttribute('href');
  function unavailable() {
    host.hidden = true;
    input.disabled = true;
    if (reset) reset.disabled = true;
    if (note) note.hidden = false;
    if (delta) delta.textContent = '—';
    lab.setAttribute('href', initialLink);
    section.dataset.response = 'unavailable';
  }
  try {
    const [
      {makeCircuit}, {applyCircuitAnalysis,captureCircuitState,circuitStateURL},
      {forgeResponse}, {fractionFromFrequency, inspectResponse}
    ] = await Promise.all([
      import('../wiring-generator/model.mjs?build=sentinel77a-c1'),
      import('../electronics/state/circuit-state.mjs?build=afbac1358e782b588d222960eebb03f170a026bb'),
      import('../circuit-forge/response.mjs?v=118'),
      import('../electronics/response/analysis.mjs?build=afbac1358e782b588d222960eebb03f170a026bb')
    ]);
    const circuit = makeCircuit({guitar:'les-paul',wiring:'modern',position:'neck',neckCap:'0.022',bleed:'none'});
    function evaluate(tone) {
      applyCircuitAnalysis(circuit, {controlPositions:{neck:{volume:10,tone}}});
      const report = forgeResponse(circuit,241);
      if (!report.supported) throw Error('Unsupported circuit');
      return report.points;
    }
    const comparison = evaluate(10);
    host.hidden = false;
    const draw = createPlot(host, fractionFromFrequency);
    let frame;
    function update() {
      frame = 0;
      try {
        const tone = input.valueAsNumber;
        const points = evaluate(tone);
        const probe = inspectResponse({points,reference:comparison},probeHz);
        draw(points, comparison, tone, probe);
        level.textContent = String(tone);
        input.setAttribute('aria-valuetext', tone + ' out of 10');
        if (delta) delta.textContent = db(probe.delta);
        lab.href = circuitStateURL('/circuit-forge/', captureCircuitState(circuit), {mode:'signal'});
        if (note) note.hidden = true;
        input.disabled = false;
        if (reset) reset.disabled = false;
        section.dataset.response = 'ready';
      } catch (err) { console.warn("Signal Lab unavailable",err.message); unavailable(); }
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    input.addEventListener('input',schedule);
    input.addEventListener('change',schedule);
    reset?.addEventListener('click', () => { input.value = input.defaultValue; schedule(); });
    update();
  } catch (err) { console.warn("Signal Lab unavailable",err.message); unavailable(); }
}
