// Keep the entire routes-and-copy layer usable while the optional studio loads.
const home = document.querySelector('#ph-home');
const get = selector => home.querySelector(selector);
const viewport = get('.mn-grid'), poster = get('#mn-poster'), canvas = get('canvas');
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
const header = document.querySelector('.site-header');
const stops = [0,.28,.94];
const study = ['full','pot','715'];
let paused = preference.matches || Boolean(navigator.connection?.saveData);
let state, scene, loading = false, explored = false, visible = true;
let pending = 0, index = 0, chapter = -1, angle = 0, dragging = false;
let progress = 0, posterKey = 'hero';

function setState(value) {
  state = home.dataset.state = value;
  motion.hidden = state === 'fallback';
  motion.textContent = paused ? 'Enable 3D' : 'Pause motion';
  motion.setAttribute('aria-pressed',String(paused));
  canvas.tabIndex = state === 'ready' ? 0 : -1;
  canvas.setAttribute('aria-hidden',String(state !== 'ready'));
  poster.setAttribute('aria-hidden',String(state === 'ready'));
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

function resetView() {
  if (angle) scene?.rotate(-angle);
  angle = 0;
  reset.hidden = true;
}

// PHANTASM idles once the zoom weight reaches one. A direct switch
// between two close-ups keeps that weight, but still needs frames for
// the camera to settle on the new part. Match its capped 120 ms step.
let framing = 0;
function frameCloseUp() {
  cancelAnimationFrame(framing);
  delete canvas.dataset.reframing;
  if (!index || !scene || paused || state !== 'ready') return;
  let previous = performance.now(), remaining = 840;
  canvas.dataset.reframing = study[index];
  function follow(now) {
    remaining -= clamp(now - previous,0,120);
    previous = now;
    if (remaining <= 0 || !visible || paused || state !== 'ready') {
      delete canvas.dataset.reframing;
      return;
    }
    scene.inspect(study[index]);
    framing = requestAnimationFrame(follow);
  }
  framing = requestAnimationFrame(follow);
}

function select(value) {
  index = (value + parts.length) % parts.length;
  get('[data-name]').textContent = labels[index];
  get('[data-index]').textContent = '0' + (index + 1) + ' / 03';
  get('#ph-part-note').textContent = notes[index];
  canvas.setAttribute('aria-label', labels[index] + '. Drag or use the left and right arrow keys to rotate. Home resets the view.');
  parts.forEach((el,i) => el.setAttribute('aria-pressed',String(i === index)));
  resetView();
  update();
  frameCloseUp();
}

// Match PHANTASM's pinned travel, chapter boundaries and 0..3 scene clock.
// Only an explicit close-up outside the assembly chapter borrows its camera.
function update() {
  if (!scene || paused || state === 'fallback') { still(); return; }
  scene.setVisible(visible);
  scene.setProgress(3 * (index ? clamp(progress,.28,.72) : progress));
  scene.inspect(study[index]);
}

function measure() {
  pending = 0;
  const box = home.getBoundingClientRect();
  const top = header.getBoundingClientRect().bottom;
  const travel = Math.max(1,home.offsetHeight - viewport.offsetHeight);
  progress = clamp((top - box.top) / travel);
  visible = box.bottom > top && box.top < innerHeight;
  const next = progress < .2 ? 0 : progress < .8 ? 1 : 2;
  if (next !== chapter) {
    chapter = next;
    home.dataset.chapter = String(next);
    pages.forEach((page,i) => {
      page.inert = i !== chapter;
      page.classList.toggle('mn-current',i === chapter);
      if (i === chapter) page.scrollTop = 0;
    });
    if (index) select(0);
  }
  update();
  if (explored && visible && state === 'idle') start();
}
function schedule() {
  if (!pending) pending = requestAnimationFrame(measure);
}
function jump(i,instant=false) {
  const top = scrollY + home.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
  const travel = home.offsetHeight - viewport.offsetHeight;
  scrollTo({top:top + stops[i]*travel,behavior:instant || paused ? 'instant' : 'smooth'});
}
for (const link of home.querySelectorAll('a[href^="#ph-"]')) {
  link.addEventListener('click',event => {
    const i = pages.findIndex(page=>'#' + page.id === link.hash);
    if (i < 0) return;
    event.preventDefault();
    jump(i,event.detail === 0);
    if (event.detail === 0) {
      measure();
      pages[i].focus({preventScroll:true});
    }
  });
}
function followHash() {
  const i = pages.findIndex(page=>'#' + page.id === location.hash);
  if (i >= 0) jump(i,true);
}
addEventListener('hashchange',followHash);

function fallback() {
  scene?.setVisible(false);
  setState('fallback');
  reset.hidden = true;
  still();
}
function reveal() {
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if (!paused && state !== 'fallback' && scene) setState('ready');
  }));
}
async function start() {
  if (paused || scene || loading || state === 'fallback' || document.hidden) return;
  loading = true;
  setState('loading');
  const guard = setTimeout(fallback,30000);
  try {
    const {createScene,preloadSpecimen} = await import('/assets/bleed115d/scene.bundle.mjs?v=118');
    if (paused || state === 'fallback') return;
    await preloadSpecimen();
    if (paused || state === 'fallback') return;
    scene = createScene(canvas,{onReady:reveal,onError:fallback});
    if (!scene) { fallback(); return; }
    scene.setPaused(false,preference.matches);
    measure();
  } catch { fallback(); }
  finally { loading = false; clearTimeout(guard); }
}

function pause(value) {
  if (state === 'fallback') return;
  paused = value;
  scene?.setPaused(value,preference.matches);
  if (paused) {
    scene?.setVisible(false);
    setState('paused');
    resetView();
    still();
  } else if (scene) {
    update();
    reveal();
  } else {
    setState('idle');
    explore();
  }
}

// The original renderer owns pointer capture, drag, camera easing, pixel
// density, lighting, resize and context loss. Track only the reset offset.
canvas.addEventListener('pointerdown',()=>{ dragging = true; });
canvas.addEventListener('pointerup',()=>{ dragging = false; });
canvas.addEventListener('pointercancel',()=>{
  dragging = false;
  canvas.dispatchEvent(new PointerEvent('pointerup'));
});
canvas.addEventListener('pointermove',event=>{
  if (dragging) {
    angle += event.movementX * .012;
    reset.hidden = false;
  }
});
canvas.addEventListener('keydown',event=>{
  if (event.key === 'Home' || event.key === 'Escape') resetView();
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const turn = event.key === 'ArrowLeft' ? -.2 : .2;
    scene.rotate(turn);
    angle += turn;
    reset.hidden = false;
  } else return;
  event.preventDefault();
});
reset.addEventListener('click',resetView);
motion.addEventListener('click',()=>pause(!paused));
preference.addEventListener('change',e=>pause(e.matches));
get('[data-next]').addEventListener('click',()=>select(index+1));
get('[data-prev]').addEventListener('click',()=>select(index-1));
parts.forEach((el,i)=>el.addEventListener('click',()=>select(i)));
for (const selector of ['.mn-options','.mn-viewbar','.mn-parts']) get(selector).hidden = false;

function explore() {
  explored = true;
  if (visible) start();
}
setState(paused ? 'paused' : 'idle');
for (const event of ['pointermove','pointerdown','keydown','focusin']) home.addEventListener(event,explore,{once:true,passive:true});
window.addEventListener('scroll',()=>{ explored = true; schedule(); },{passive:true});
window.addEventListener('resize',schedule);
document.addEventListener('visibilitychange',schedule);
if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(header);
measure();
if (location.hash) followHash();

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
