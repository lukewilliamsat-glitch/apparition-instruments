// Chromium smoke test for the final workshop section. Run from the candidate root.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const root = path.resolve('static');
const origin = 'https://workshop.test';
const route = '/interactive-tools/';
const instrument = route + 'bench-sv017.webp';
const output = path.resolve('review/bench');
const fontImport = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap';

async function check(browser, width, reducedMotion) {
  const mode = width + 'px ' + reducedMotion;
  const context = await browser.newContext({
    viewport: {width, height: 900}, deviceScaleFactor: width === 390 ? 2 : 1,
    reducedMotion, hasTouch: width < 800, isMobile: width < 800,
    locale: 'en-GB', serviceWorkers: 'block'
  });
  context.setDefaultTimeout(12000);
  const errors = [];
  try {
    await context.route('**/*', async handler => {
      const request = handler.request();
      const url = new URL(request.url());
      if (request.method() === 'GET' && request.resourceType() === 'stylesheet' && url.href === fontImport)
        return handler.fulfill({contentType:'text/css', body:'/* Offline fallback */'});
      const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
      if (request.method() === 'GET' && url.origin === origin && file.startsWith(root + path.sep)) {
        // Keep the real navigation, workshop motion, fonts and CSS. Only live store feeds are omitted.
        if (url.pathname === '/operations/public.mjs')
          return handler.fulfill({contentType:'text/javascript', body:'export function bootOperations(){}'});
        if (fs.statSync(file, {throwIfNoEntry:false})?.isFile() && !/singlecut\.svg/i.test(url.pathname))
          return handler.fulfill({path:file, contentType:file.endsWith('.mjs') ? 'text/javascript' : undefined});
      }
      errors.push(request.method() + ' blocked ' + url.origin + url.pathname);
      return handler.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + route, {waitUntil:'load'});
    const notes = page.locator('.im-notes');
    const image = notes.locator('.im-wrap .im-instrument img[src="' + instrument + '"]');
    const guide = notes.locator('a[href="/luthier-hub/"]');
    assert.equal(await image.count(), 1, mode + ' SV-017 still');
    assert.equal(await guide.count(), 1, mode + ' guides link');
    assert.match(await guide.innerText(), /guide/i);
    await notes.evaluate(async section => {
      await document.fonts.ready;
      section.scrollIntoView({behavior:'instant', block:'center'});
    });
    await image.evaluate(async img => {
      await img.decode();
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const result = await image.evaluate(img => {
      const section = img.closest('.im-notes');
      const area = section.getBoundingClientRect();
      const footer = document.querySelector('footer').getBoundingClientRect();
      const box = img.getBoundingClientRect();
      const inside = r => r.left >= area.left - 1 && r.right <= area.right + 1 &&
        r.top >= area.top - 1 && r.bottom <= Math.min(area.bottom, footer.top) + 1;
      // Use actual lines of type, not the empty space at the end of a grid column.
      const lines = [...section.querySelectorAll('h2,p,a')].flatMap(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()].filter(r => r.width && r.height);
      });
      // The empty corners of the angled WebP can extend beyond the grid. Project
      // its visible pixels about the transformed image centre, ignoring translation
      // in the matrix because getBoundingClientRect already includes it.
      const matrix = new DOMMatrix(getComputedStyle(img.closest('.im-instrument')).transform);
      const canvas = document.createElement('canvas');
      canvas.width = 540;
      canvas.height = 190;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let solid = 0, clipped = 0, overlaps = 0;
      for (let i = 0; i < pixels.length / 4; i++) {
        if (pixels[4*i+3] < 64) continue;
        solid++;
        const x = ((i % canvas.width + .5) / canvas.width - .5) * img.offsetWidth;
        const y = ((Math.floor(i / canvas.width) + .5) / canvas.height - .5) * img.offsetHeight;
        const left = box.left + box.width / 2 + matrix.a*x + matrix.c*y;
        const top = box.top + box.height / 2 + matrix.b*x + matrix.d*y;
        if (left <= area.left || left >= area.right || top <= area.top ||
            top >= Math.min(area.bottom, footer.top)) clipped++;
        if (lines.some(r => left >= r.left && left <= r.right && top >= r.top && top <= r.bottom)) overlaps++;
      }
      return {
        width: innerWidth, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        src: new URL(img.currentSrc).pathname, size: [img.naturalWidth, img.naturalHeight],
        css: [...document.querySelectorAll('link[rel="stylesheet"]')].every(link => !!link.sheet),
        visible: img.checkVisibility({opacityProperty:true, visibilityProperty:true}),
        fits: document.documentElement.scrollWidth <= innerWidth + 1 && area.left >= -1 &&
          area.right <= innerWidth + 1 && area.bottom <= footer.top + 1 && !clipped,
        separated: lines.length >= 3 && lines.every(inside) && !overlaps,
        solid, clipped, overlaps,
        guitar: [img.offsetWidth, img.offsetHeight], section: [area.width, area.height]
      };
    });
    const detail = mode + ' ' + JSON.stringify(result);
    assert.deepEqual(errors, [], mode);
    assert.equal(result.width, width, detail);
    assert.equal(result.reduced, reducedMotion === 'reduce', detail);
    assert.equal(result.src, instrument, detail);
    assert.deepEqual(result.size, [2160, 760], detail);
    assert(result.css && result.visible && result.fits && result.separated && result.solid > 1000, detail);
    const [w, h] = result.guitar;
    assert(w >= Math.min(210, width * 0.65) && Math.abs(h - w * 760 / 2160) < 1.5, detail);
    if (reducedMotion === 'no-preference')
      await notes.screenshot({path:path.join(output, 'bench-' + width + '.png'), scale:'device'});
    // Trial clicks perform hit testing without navigating into a different tool.
    await guide.click({trial:true});
    assert.deepEqual(errors, [], mode);
    console.log('PASS workshop bench', mode, 'guitar', Math.round(w), 'x', Math.round(h));
  } finally {
    await context.close();
  }
}

(async () => {
  assert.doesNotMatch(fs.readFileSync(path.join(root, route, 'index.html'), 'utf8'), /singlecut\.svg/i);
  assert(fs.statSync(path.join(root, 'luthier-hub/index.html')).isFile());
  fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || process.env.CHROME_BIN,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', '--disable-webgl']
  });
  try {
    for (const width of [320,390,768,1024,1440])
      for (const motion of ['no-preference','reduce']) await check(browser, width, motion);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
