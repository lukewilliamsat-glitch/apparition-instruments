// Keep the entire routes-and-copy layer usable while the optional studio loads.
const home = document.querySelector('#ph-home');
const get = selector => home.querySelector(selector);
const frame = get('.mn-frame'), poster = get('#mn-poster'), canvas = get('canvas');
const pages = [...home.querySelectorAll('.mn-page')];
const parts = [...home.querySelectorAll('[data-part]')];
const motion = get('#ph-motion'), reset = get('[data-reset]');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const labels = ['Les Paul harness', 'CTS 500 kΩ pot', 'Orange Drop 715P'];
const notes = [
  get('#ph-part-note').textContent,
  'CTS 450G · 500 kΩ. Turning the shaft moves a contact along the resistive track inside.',
  'Orange Drop 715P · 0.022 µF. The capacitor helps set which frequencies roll off as you turn down the tone.'
];
const clamp = (n, lo = 0, hi = 1) => Math.max(lo,Math.min(hi,n));
let stage, controller, pending = 0, width = 0, ratio = 0;
let index = 0, chapter = 0, yaw = 0, pitch = 0, drag;
let paused = preference.matches || Boolean(navigator.connection?.saveData);
let state = 'idle', posterKey = 'hero', lastPose = '';

function labelModel() {
  canvas.setAttribute('aria-label',labels[index] + '. Drag or use the arrow keys to rotate. Home resets the view.');
}
labelModel();
function setState(value) {
  state = home.dataset.state = value;
  motion.hidden = value === 'fallback';
  motion.textContent = paused ? 'Enable 3D' : 'Pause motion';
  canvas.tabIndex = state === 'ready' ? 0 : -1;
  canvas.setAttribute('aria-hidden', String(state !== 'ready'));
  poster.setAttribute('aria-hidden', String(state === 'ready'));
}

function still() {
  const key = index ? parts[index].dataset.part : ['hero','flight','final'][chapter];
  if (key === posterKey) return;
  posterKey = key;
  if (key === 'hero') poster.srcset = '/monolith/small.webp 960w, /monolith/hero.webp 2016w';
  else poster.removeAttribute('srcset');
  poster.src = '/monolith/' + key + '.webp';
  poster.alt = index ? labels[index] : (chapter === 1 ? 'Exploded view of the four pots and two capacitors' : 'Les Paul harness with CTS controls and Orange Drop capacitors');
}

function release() {
  controller?.abort();
  controller = null;
  stage?.dispose();
  stage = null;
  lastPose = '';
  width = 0;
  resetView();
}
function fallback() {
  setState('fallback');
  release();
  still();
}

function render() {
  pending = 0;
  if (document.hidden) return;
  const rect = home.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > innerHeight) return;
  const middle = pages[1].offsetTop - pages[0].offsetTop;
  const end = pages[2].offsetTop - pages[0].offsetTop;
  const y = -rect.top;
  const p = y <= middle ? clamp(y / middle) : 1 + clamp((y - middle) / (end - middle));
  const next = Math.round(p);
  if (next !== chapter) {
    chapter = next;
    if (index || yaw || pitch) select(0);
  }
  if (!stage) { if (state !== 'ready') still(); return; }
  const w = frame.clientWidth;
  if (!w) return;
  const scale = Math.min(2, devicePixelRatio || 1, 2048 / w);
  const advance = clamp((p - .09) / 1.78);
  const spread = clamp((1 - Math.abs(p - 1) - .09) / .74);
  const pose = [index, spread, advance, yaw, pitch, w, scale].join();
  if (lastPose === pose) return;
  try {
    if (width !== w || ratio !== scale) {
      width = w; ratio = scale;
      stage.resize(w,w*2/3,scale);
    }
    // Pull back as the visitor turns an object, keeping the long leads in frame.
    const zoom = 1 - (index ? .2 : .28) * clamp(Math.hypot(yaw,pitch)*1.45);
    stage.draw({part:parts[index].dataset.part, spread, advance, yaw, pitch, zoom});
    lastPose = pose;
    if (state !== 'ready') setState('ready');
  } catch { fallback(); }
}

function request() {
  if (!pending) pending = requestAnimationFrame(render);
}

async function start() {
  if (paused || state !== 'idle' || document.hidden || home.getBoundingClientRect().bottom < 0) return;
  setState('loading');
  const task = controller = new AbortController();
  const guard = setTimeout(() => { if (controller === task) fallback(); }, 20000);
  try {
    const {createStage} = await import('./stage.mjs');
    task.signal.throwIfAborted();
    const instance = await createStage(canvas,task.signal);
    if (task.signal.aborted) { instance.dispose(); return; }
    stage = instance;
    request();
  } catch {
    if (!task.signal.aborted) fallback();
  } finally { clearTimeout(guard); }
}

function setPaused(value) {
  paused = value;
  if (state === 'fallback') return;
  if (paused) {
    setState('paused');
    release();
    still();
  } else {
    setState('idle');
    start();
  }
}

function resetView() {
  drag = null;
  yaw = pitch = 0;
  reset.hidden = true;
  request();
}
function select(value) {
  index = (value + parts.length) % parts.length;
  get('[data-name]').textContent = labels[index];
  labelModel();
  get('[data-index]').textContent = '0' + (index+1) + ' / 03';
  get('#ph-part-note').textContent = notes[index];
  parts.forEach((el,i) => el.setAttribute('aria-pressed',String(i === index)));
  resetView();
  if (!stage) still();
}

function turn(x,y) {
  yaw += x;
  pitch = clamp(pitch+y,-Math.PI,Math.PI);
  reset.hidden = false;
  request();
}
canvas.addEventListener('pointerdown',e => {
  if (!e.isPrimary || e.button !== 0 || state !== 'ready') return;
  drag = e;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e => {
  if (drag?.pointerId !== e.pointerId) return;
  turn((e.clientX - drag.clientX)*.009,(e.clientY - drag.clientY)*.009);
  drag = e;
});
canvas.addEventListener('lostpointercapture',() => { drag = null; });
canvas.addEventListener('keydown',e => {
  const step = .14;
  const movement = {ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
  if (e.key === 'Home' || e.key === 'Escape') resetView();
  else if (movement) turn(...movement);
  else return;
  e.preventDefault();
});
canvas.addEventListener('webglcontextlost',fallback);
reset.addEventListener('click',resetView);
motion.addEventListener('click',() => setPaused(!paused));
preference.addEventListener('change',e => setPaused(e.matches));
get('[data-next]').addEventListener('click',() => select(index+1));
get('[data-prev]').addEventListener('click',() => select(index-1));
parts.forEach((el,i) => el.addEventListener('click',() => select(i)));
for (const selector of ['.mn-options','.mn-viewbar','.mn-parts']) get(selector).hidden = false;

// Never attach a render loop or a scroll handler which cancels native scrolling.
setState(paused ? 'paused' : 'idle');
for (const event of ['pointermove','pointerdown','keydown']) window.addEventListener(event,start,{once:true,passive:true});
window.addEventListener('scroll',() => { if (state === 'idle') start(); request(); },{passive:true});
window.addEventListener('resize',request);
document.addEventListener('visibilitychange',request);
if ('ResizeObserver' in window) new ResizeObserver(request).observe(frame);
request();

const lab = document.querySelector('#signal-forge');
async function connect() {
  try { await (await import('./response.mjs')).init(lab); }
  catch (err) { console.warn("Could not load response",err.message); lab.dataset.response = 'unavailable'; }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(e=>e.isIntersecting)) { observer.disconnect(); connect(); }
  },{rootMargin:'640px'});
  observer.observe(lab);
} else connect();

// The shared presentation contains archive entries as well as current news.
// Reuse the same request and renderer without re-advertising expired closures.
async function news() {
  const section = document.querySelector('[data-latest-news-home]');
  const [{readOperationsPresentation}, {newsCards}] = await Promise.all([
    import('../backend/site-operations.mjs?build=sentinel77a-c1'),
    import('../operations/news-render.mjs?build=sentinel77a-c1')
  ]);
  const {news:posts = []} = await readOperationsPresentation();
  function paint() {
    const now = Date.now();
    const current = posts.filter(p => Date.parse(p.publication_at) <= now &&
      (!p.expires_at || now < Date.parse(p.expires_at))).slice(0,3);
    section.querySelector('[data-news-cards]').innerHTML = newsCards(current);
    section.hidden = current.length === 0;
    const times = posts.flatMap(p=>[p.publication_at,p.expires_at]).map(Date.parse).filter(t=>t>now);
    if (times.length) setTimeout(paint,Math.min(2147483647,Math.min(...times)-now+50));
  }
  paint();
}
news().catch(()=>{ /* The archive is always available in the footer. */ });
