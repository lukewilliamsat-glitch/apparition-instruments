// Exercise the checked-in Deno handler, renderer and SMTP client in one process.
// HTTP, TLS and SQL responses are synthetic. The companion PostgreSQL tests
// exercise the actual locking, consent, eligibility and expiry rules.
const assert = require('node:assert/strict')
const origin = 'https://apparitioninstruments.co.uk'
const site = origin + '/newsletter/'
const api = 'https://fixture.invalid'
const env = {
  SUPABASE_URL: api, SUPABASE_SERVICE_ROLE_KEY: 'fixture',
  SMTP_HOST: 'smtp.invalid', SMTP_PORT: '465', SMTP_FROM_NAME: 'Workshop',
  SMTP_FROM_EMAIL: 'sender@example.invalid', SMTP_USER: 'fixture', SMTP_PASSWORD: 'test'
}
const uid = n => 'f3512377-7691-4f64-9245-' + String(n).padStart(12, '0')
const email = 'sample+newsletter@example.invalid'
const [ticket, stop, receipt, admin, customer, issue, member] = [1, 2, 3, 4, 5, 6, 7].map(uid)
let handler, mode, connections = 0, closed = 0, live = true
const replies = [], inbox = [], violations = [], errors = []
const ok = (condition, label) => {
  if (!condition) { violations.push(label); throw Error(label) }
}
const equal = (v, expected, label) => {
  try { assert.deepStrictEqual(v, expected) }
  catch { ok(false, label) }
}
function rpc(action, data, response, actor = null) {
  replies.push({ call: { p_actor: actor, p_action: action, p_data: data }, response })
}
globalThis.fetch = async (url, options) => {
  if (url === site) {
    equal(options.redirect, 'error', 'join landing page should not follow redirects')
    return new Response(live ? '<form id="join-letter"></form>' : 'out of service')
  }
  if (url === api + '/auth/v1/user') {
    equal(options.headers.apikey, 'fixture', 'auth validation key')
    const auth = options.headers.Authorization
    return auth === 'Bearer operator' ? Response.json({ id: admin }) :
      auth === 'Bearer other' ? Response.json({ id: customer }) : new Response(null, { status: 401 })
  }
  equal(url, api + '/rest/v1/rpc/herald3_letters', 'unexpected fetch')
  equal(options.method, 'POST', 'RPC method')
  equal(options.headers.Authorization, 'Bearer fixture', 'RPC service authorization')
  equal(options.headers.apikey, 'fixture', 'RPC service key')
  const next = replies.shift()
  ok(next, 'unscheduled RPC')
  equal(JSON.parse(options.body), next.call, 'unexpected RPC parameters for ' + next.call.p_action)
  const payload = typeof next.response === 'function' ? await next.response() : next.response
  return payload === null ? new Response(null, { status: 403 }) : Response.json(payload)
}
function decode(payload) {
  ok(payload.endsWith('\r\n.\r\n'), 'SMTP terminator')
  const parts = payload.split('--apparition-workshop-news')
  equal(parts.length, 4, 'multipart boundary')
  ok(parts[0].includes('To: <' + email + '>'), 'mailbox')
  const subject = [...parts[0].matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)]
    .map(m => Buffer.from(m[1], 'base64').toString('utf8')).join('')
  ok(subject && !subject.includes('�'), 'UTF-8 subject')
  const pieces = ['plain', 'html'].map((type, index) => {
    const [headers, body] = parts[index + 1].split('\r\n\r\n')
    ok(headers.includes('text/' + type + '; charset=UTF-8') &&
       headers.includes('Content-Transfer-Encoding: base64'), 'MIME type')
    ok(body.trim().split('\r\n').every(line => line.length <= 76), 'MIME wrapping')
    const content = Buffer.from(body, 'base64').toString('utf8')
    ok(!content.includes('�') && !content.includes(receipt) && !content.includes(admin), 'MIME disclosure')
    return content
  })
  inbox.push({ subject, pieces })
}
globalThis.Deno = {
  env: { get: name => env[name] },
  serve(fn) { ok(!handler, 'multiple handlers'); handler = fn },
  async connectTls(endpoint) {
    equal(endpoint, { hostname: env.SMTP_HOST, port: 465 }, 'unexpected TLS target')
    connections++
    const steps = [
      ['EHLO apparitioninstruments.co.uk', '250-test\r\n250 AUTH LOGIN'],
      ['AUTH LOGIN', '334 user'], [btoa(env.SMTP_USER), '334 pass'], [btoa(env.SMTP_PASSWORD), '235 ok'],
      ['MAIL FROM:<' + env.SMTP_FROM_EMAIL + '>', '250 ok'],
      ['RCPT TO:<' + email + '>', mode === 'failed' ? '550 rejected' : '250 ok'],
      ['DATA', '354 begin'], [null, mode === 'unknown' ? null : '250 accepted'], ['QUIT', '221 bye']
    ]
    let pending = '220 test\r\n', buffer = '', ended = false
    return {
      async read(bytes) {
        if (pending === null) return null
        ok(pending.length && !ended, 'unexpected SMTP read')
        const chunk = pending.slice(0, 7)
        pending = pending.slice(chunk.length)
        bytes.set(Buffer.from(chunk))
        return chunk.length
      },
      async write(bytes) {
        ok(!ended && steps.length, 'unexpected SMTP write')
        const n = Math.min(241, bytes.length)
        buffer += Buffer.from(bytes.subarray(0, n)).toString('ascii')
        const [expected, reply] = steps[0]
        if (buffer.endsWith(expected === null ? '\r\n.\r\n' : '\r\n')) {
          if (expected === null) decode(buffer)
          else equal(buffer, expected + '\r\n', 'SMTP command')
          steps.shift()
          pending = reply === null ? null : reply + '\r\n'
          buffer = ''
        }
        return n
      },
      close() { ok(!ended, 'SMTP double-close'); ended = true; closed++ }
    }
  }
}

async function request(action, data, status, expected, auth, extraHeaders = {}) {
  const headers = { origin, 'Content-Type': 'application/json', ...extraHeaders }
  if (auth) headers.Authorization = 'Bearer ' + auth
  const result = await handler(new Request(api + '/edge', {
    method: 'POST', headers, body: JSON.stringify({ action, ...data })
  }))
  equal(result.status, status, action + ' HTTP status')
  equal(result.headers.get('cache-control'), 'no-store', 'no response cache')
  equal(result.headers.get('access-control-allow-origin'), origin, 'allowed origin')
  const raw = await result.text()
  if (auth !== 'operator') {
    ok([email, receipt, ticket, stop].every(value => !raw.includes(value)), 'private response data')
  }
  equal(JSON.parse(raw), expected, action + ' response')
}
function clear() {
  equal(replies.length, 0, 'missing RPC calls')
  equal(inbox.length, 0, 'unexpected mail')
  equal(closed, connections, 'leaked SMTP connection')
  equal(violations.length, 0, 'mock error')
}
function checkMail(kind, office, offer = false) {
  const mail = inbox.shift()
  ok(mail, 'mail missing')
  for (const body of mail.pieces) {
    const postal = /\b[A-Z]{1,2}[0-9][0-9A-Z]? ?[0-9][A-Z]{2}\b/i.test(body)
    equal(postal, office, kind + ' postal address')
    equal(body.includes(site + '#confirm=' + ticket), kind === 'confirmation', 'confirmation route')
    equal(body.includes(site + '#stop=' + stop), kind !== 'confirmation', 'unsubscribe route')
    equal(body.includes('APPARITION10'), offer, 'discount copy')
    equal(body.includes(origin + '/?ref=welcome'), offer, 'automatic discount link')
    ok(body.includes('17454761'), 'company number')
  }
  return mail
}

async function run() {
  await import('./function/index.ts')
  ok(typeof handler === 'function', 'Deno handler')
  const yes = { ok: true }, no = { ok: false }
  const join = { email: ' Sample+Newsletter@Example.Invalid ', consent: true }
  const verify = { token: ticket }
  const unsub = { token: stop }
  for (const consent of [false, 'true', 1, null, undefined])
    await request('join', { email, consent }, 400, {})
  await request('join', { ...join, email: 'invalid' }, 400, {})
  await request('join', join, 403, {}, null, { origin: 'https://other.invalid' })
  await request('join', { ...join, company: 'hidden' }, 200, yes)
  await request('confirm', { token: ['invalid'] }, 400, {})
  await request('stop', { token: 'invalid' }, 400, {})
  live = false
  await request('join', join, 503, {})
  live = true
  equal(connections, 0, 'consent gate')
  rpc('join', { email }, { ticket })
  await request('join', join, 200, yes)
  checkMail('confirmation', false)
  rpc('join', { email }, {})
  await request('join', join, 200, yes)
  clear()
  // An expired link, a held welcome and a skipped claim never enqueue mail.
  const initial = connections
  rpc('confirm', verify, no)
  await request('confirm', verify, 200, no)
  rpc('confirm', verify, yes)
  await request('confirm', { ...verify, receipt, offer: true }, 200, yes)
  rpc('confirm', verify, { ok: true, receipt })
  rpc('welcome_claim', { receipt }, {})
  await request('confirm', verify, 200, yes)
  equal(connections, initial, 'inactive confirmations')
  clear()

  // Keep the first claim in flight while a repeated confirmation is rejected.
  let release, reached
  const ready = new Promise(resolve => { reached = resolve })
  const wait = new Promise(resolve => { release = resolve })
  rpc('confirm', verify, { ok: true, receipt })
  rpc('welcome_claim', { receipt }, () => { reached(); return wait })
  const first = request('confirm', verify, 200, yes)
  await Promise.race([ready, first.then(() => { throw Error('claim did not wait') })])
  rpc('confirm', verify, no)
  await request('confirm', verify, 200, no)
  equal(connections, initial, 'no early send')
  rpc('welcome_finish', { receipt, result: 'accepted' }, {})
  release({ email, token: stop, offer: true })
  await first
  equal(connections, initial + 1, 'one SMTP attempt')
  checkMail('welcome', true, true)
  rpc('stop', unsub, { ok: true, receipt, email })
  await request('stop', unsub, 200, yes)
  clear()

  for (const outcome of ['accepted', 'failed', 'unknown']) {
    mode = outcome
    const before = connections
    rpc('confirm', verify, { ok: true, receipt })
    rpc('welcome_claim', { receipt }, { email, token: stop, offer: false })
    rpc('welcome_finish', { receipt, result: outcome }, {})
    await request('confirm', { ...verify, offer: true, email: 'another@example.invalid' }, 200, yes)
    rpc('confirm', verify, no)
    await request('confirm', verify, 200, no)
    equal(connections, before + 1, 'no welcome retries')
    if (mode !== 'failed') checkMail('welcome', false)
    clear()
  }
  mode = 'accepted'
  rpc('confirm', verify, { ok: true, receipt })
  rpc('welcome_claim', { receipt }, null)
  await request('confirm', verify, 200, yes)
  equal(errors.length, 1, 'sanitised welcome error')
  ok(errors.every(e => [email, receipt, ticket, stop].every(v => !e.includes(v))), 'error log disclosure')
  clear()

  for (const action of ['desk', 'save', 'discard', 'launch', 'remove', 'next', 'welcome_config'])
    await request(action, {}, 401, {})
  for (const action of ['claim', 'finish', 'welcome_claim', 'welcome_finish'])
    await request(action, { receipt }, 403, {}, 'operator')
  await request('desk', {}, 403, {}, 'bad')
  rpc('desk', { p_actor: admin }, null, customer)
  await request('desk', { p_actor: admin }, 409, {}, 'other')
  const summary = { active: 1, members: [{ email }], welcomeCounts: { accepted: 1 } }
  rpc('desk', {}, summary, admin)
  await request('desk', {}, 200, summary, 'operator')
  const config = { revision: 2, enabled: false }
  rpc('welcome_config', config, yes, admin)
  await request('welcome_config', config, 200, yes, 'operator')
  const draft = { id: issue, subject: 'Wiring & tone', body: '500 kΩ or 250 kΩ?' }
  rpc('save', draft, { id: issue }, admin)
  await request('save', draft, 200, { id: issue }, 'operator')
  rpc('claim', { id: issue }, { ...draft, email, member, token: stop }, admin)
  rpc('finish', { id: issue, member, result: 'accepted' }, {}, admin)
  await request('next', { id: issue }, 200, { result: 'accepted' }, 'operator')
  const campaign = checkMail('campaign', true)
  equal(campaign.subject, draft.subject, 'campaign subject')
  ok(campaign.pieces.every(part => part.includes(draft.body)), 'campaign encoding')
  rpc('claim', { id: issue }, {}, admin)
  await request('next', { id: issue }, 200, { done: true }, 'operator')
  clear()
  console.log('PASS isolated newsletter handler, consent, private receipts, duplicate and delayed confirmation, welcome outcomes, stop, admin checks and multipart SMTP')
}
const originalError = console.error
console.error = (...args) => errors.push(args.join(' '))
run().catch(error => {
  originalError('Edge regression failed:', violations[0] || error.name, error.stack?.split('\n').find(line => line.includes('edge-test.cjs')))
  process.exitCode = 1
}).finally(() => { console.error = originalError })
