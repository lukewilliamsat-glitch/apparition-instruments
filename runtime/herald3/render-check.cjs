// Node 22.20 with its built-in TypeScript loader. No live links are followed.
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')

const host = 'https://apparitioninstruments.co.uk'
const token = 'f3512377-7691-4f64-9245-deadbeef0001'
const office = '1 Sample Road, Test Town, ZZ1 1ZZ'
const mail = 'luke@apparitioninstruments.co.uk'
const confirm = host + '/newsletter/#confirm=' + token
const stop = host + '/newsletter/#stop=' + token
const offer = host + '/?ref=welcome'
const body = 'What changes when you turn down the volume?\n\nThis month we’re looking at treble bleeds, 0.022 µF capacitors & pickup choice.\n\nAll the best,\nLuke'
const subject = 'A closer look at volume controls'
const variants = {
  confirm: [confirm],
  welcome: [stop],
  offer: [offer, stop],
  issue: [stop],
  long: [stop]
}
const links = kind => [...variants[kind], 'mailto:' + mail]

async function main() {
  const { confirmation, welcome, issue } = await import('./function/mail.ts')
  const notes = {
    confirm: confirmation(token),
    welcome: welcome(token, false, office),
    offer: welcome(token, true, office),
    issue: issue(token, subject, body, office),
    long: issue(token, 'W'.repeat(120), 'G'.repeat(6000), office)
  }
  // Deliberately use an inert, non-HTML tag to check both types of copy.
  const fragment = '<draft attr="double">&\'single\'</draft>'
  const literal = issue(token, fragment, fragment + '\r\n\r\nTwo  spaces', office)
  assert(!literal.html.includes('<draft'))
  assert(literal.html.includes('&lt;draft attr=&quot;double&quot;&gt;&amp;&#39;single&#39;&lt;/draft&gt;<br><br>Two  spaces'))
  assert(literal.text.includes(fragment + '\r\n\r\nTwo  spaces'))
  assert.equal(literal.subject, fragment)
  assert.equal(notes.issue.subject, subject)
  assert(notes.issue.text.includes(body))
  assert.throws(() => confirmation('invalid'), /link/)
  assert.throws(() => welcome('', true, office), /link/)
  assert.throws(() => welcome(token, false, '  '), /office/)
  assert.throws(() => issue(token, subject, body, ''), /office/)
  assert.throws(() => issue(token, subject + '\r\nMore', body, office), /copy/)
  for (const value of [null, undefined, 'true', 1, {}])
    assert.deepEqual(welcome(token, value, office), notes.welcome)
  for (const [kind, { subject, html, text }] of Object.entries(notes)) {
    assert(subject && !/[\r\n]/.test(subject))
    assert(Buffer.byteLength(html) < 100 * 1024)
    assert(!/<(?:script|form|iframe|input|object|embed|svg)\b|\bon\w+\s*=|javascript:|data:|url\(|@import/i.test(html))
    assert.deepEqual([...html.matchAll(/<a href="([^"]+)"/g)].map(m => m[1]), links(kind))
    assert.deepEqual([...text.matchAll(/https:\/\/\S+/g)].map(m => m[0]), variants[kind])
    for (const part of [html, text]) {
      for (const required of ['Apparition Instruments Limited', '17454761', mail]) assert(part.includes(required))
      assert.equal(part.split(token).length, 2)
      assert.equal(part.includes(office), !['confirm','welcome'].includes(kind))
      assert.equal(part.includes('Unsubscribe'), kind !== 'confirm')
      assert.equal(part.includes('APPARITION10'), kind === 'offer')
      if (kind === 'offer') {
        for (const item of ['10%', 'eligible items', 'first website order', 'verified account', 'checkout', 'Delivery is excluded', 'other offers']) assert(part.includes(item))
      }
      if (kind === 'confirm') {
        assert(!/Registered office|\b[A-Z]{1,2}\d[\dA-Z]? ?\d[A-Z]{2}\b|discount|offers?|shop now|unsubscribe/i.test(part))
        assert(part.includes('24 hours') && part.includes('15 minutes'))
      }
    }
  }
  console.log('PASS newsletter copy, HTML safety, action and footer separation, availability and plain text')
  if (process.argv.includes('--pure')) return
  const { chromium } = require('playwright')
  const out = path.resolve('captures', 'herald3')
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']
  })
  try {
    const unexpected = []
    async function inbox(images) {
      const context = await browser.newContext({ serviceWorkers: 'block' })
      await context.route('**/*', route => {
        const url = route.request().url()
        const asset = ['apparition-logo-email.png', 'the-violinist-email.png'].find(n => url === host + '/assets/' + n)
        if (!asset) { unexpected.push(url); return route.abort() }
        return images ? route.fulfill({ path: path.resolve('static/assets', asset) }) : route.abort()
      })
      return context.newPage()
    }
    const normal = await inbox(true), plain = await inbox(false)
    for (const [kind, { html }] of Object.entries(notes)) {
      for (const width of [320, 390, 720, 360]) {
        const images = width !== 360
        const page = images ? normal : plain
        await page.setViewportSize({ width, height: 640 })
        await page.setContent(images ? html : html.replace(/<style>[\s\S]*?<\/style>/, ''))
        const q = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          copy: document.querySelector('.copy').innerText,
          body: document.body.innerText,
          links: Array.from(document.links, a => [a.href, a.innerText, a.getBoundingClientRect().height]),
          images: Array.from(document.images, i => [i.naturalWidth, i.alt]),
          heads: document.querySelectorAll('h1').length
        }))
        assert(q.width <= width + 1, kind + ' overflow ' + width + ' → ' + q.width)
        assert.equal(q.heads, 1)
        if (kind === 'issue') assert.equal(q.copy, body)
        assert.deepEqual(q.images.map(i => i[0]), images ? [760, 420] : [0, 0])
        assert.equal(q.images[0][1], 'Apparition Instruments')
        assert.deepEqual(q.links.map(a => a[0]), links(kind))
        for (const [href, label, height] of q.links) {
          assert(label && height >= 44, kind + ' link size at ' + width)
          if (href === stop) assert(label.startsWith('Unsubscribe'))
          if (href === confirm) assert(label.startsWith('Confirm'))
          if (href === offer) assert(label.includes('APPARITION10'))
        }
        assert.equal(q.body.includes(office), !['confirm','welcome'].includes(kind))
        assert.equal(q.body.includes('APPARITION10'), kind === 'offer')
        if (kind !== 'long' && width !== 320)
          await page.screenshot({ path: path.join(out, kind + '-' + width + '.png'), fullPage: true })
      }
      console.log('PASS newsletter', kind, '320, 390, 720px and 360px without images or head styles')
    }
    assert.deepEqual(unexpected, [])
  } finally {
    await browser.close()
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
