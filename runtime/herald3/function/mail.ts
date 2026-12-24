// Render both MIME parts from the same copy. No request data can select an action URL.
const origin = 'https://apparitioninstruments.co.uk'
const support = 'luke@apparitioninstruments.co.uk'
const company = 'Apparition Instruments Limited'
const registration = 'Registered in England & Wales · Company No. 17454761'
const font = 'Arial,Helvetica,sans-serif'
const table = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'

function esc(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}
const lines = (value: string) => esc(value).replace(/\r\n?|\n/g, '<br>')

function ticket(action: 'confirm' | 'stop', token: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token))
    throw Error('Invalid newsletter link')
  return `${origin}/newsletter/#${action}=${token}`
}

type Note = {
  subject: string
  title: string
  section: string
  preview: string
  body: string
  action?: { label: string, href: string }
  detail?: string
  note?: string
} & (
  { confirmation: true, mailing?: never } |
  { confirmation?: never, mailing: { token: string, office: string, receiptOnly?: boolean } }
)

function compose(letter: Note) {
  const { subject, title, section, preview, body, action, detail, note, mailing } = letter
  if (!subject || /[\u0000-\u001f\u007f]/.test(subject) || !body) throw Error('Invalid newsletter copy')
  if (mailing && !mailing.office?.trim()) throw Error('Missing campaign office')
  const stop = mailing ? ticket('stop', mailing.token) : ''
  const identity = [company, registration]
  if (mailing && !mailing.receiptOnly) identity.push('Registered office: ' + mailing.office.trim())
  const text = [
    subject, title !== subject ? title : '', body, detail,
    action && action.label + '\n' + action.href, note,
    stop && 'Unsubscribe from the newsletter\n' + stop,
    'Contact the workshop\n' + support, identity.join('\n')
  ].filter(Boolean).join('\n\n')

  const button = action ? `<table ${table} class="cta" style="margin:0;border-collapse:separate"><tr>
<td align="center" bgcolor="#e6bd77" style="background-color:#e6bd77;border-radius:3px;mso-padding-alt:16px 24px">
<a href="${esc(action.href)}" style="display:block;padding:16px 24px;font:700 16px/20px ${font};text-align:center;color:#191711;text-decoration:none;border-radius:3px;mso-padding-alt:0">${esc(action.label)}</a>
</td></tr></table>` : ''
  const footnote = note ? `<table ${table} width="100%"><tr><td height="23" style="height:23px;line-height:23px;font-size:1px">&nbsp;</td></tr>
<tr><td style="border-top:1px solid #514b3d;padding-top:18px;color:#cec7b8;font:14px/22px ${font}">${lines(note)}</td></tr></table>` : ''
  const html = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(subject)}</title>
<style>
body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table,td{mso-table-lspace:0;mso-table-rspace:0}
@media only screen and (max-width:500px){
.frame{padding:10px 6px!important}.mast{padding:8px 20px!important}
.inside{padding:26px 22px 28px!important}.foot{padding:16px 22px 20px!important}
h1{font-size:31px!important;line-height:35px!important}.cta{width:100%!important}
.player{width:63px!important}.gap{width:12px!important}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:#151514;color:#f4efe6;font-family:${font}">
<div style="display:none;overflow:hidden;max-height:0;font-size:1px;line-height:1px;mso-hide:all">${esc(preview)}</div>
<table ${table} width="100%" bgcolor="#151514" style="width:100%;table-layout:fixed;background-color:#151514">
<tr><td class="frame" align="center" style="padding:28px 12px">
<!--[if mso]><table ${table} width="600"><tr><td><![endif]-->
<table ${table} width="100%" bgcolor="#262621" style="width:100%;max-width:600px;table-layout:fixed;border:1px solid #504433;background-color:#262621">
<tr><td class="mast" bgcolor="#20201c" style="padding:10px 36px;background-color:#20201c;border-bottom:2px solid #bd9354">
<table ${table} width="100%" style="table-layout:fixed"><tr>
<td align="left" valign="middle" style="color:#e6bd77;font:700 19px/23px Georgia,'Times New Roman',serif">
<img src="${origin}/assets/apparition-logo-email.png" width="255" alt="Apparition Instruments" style="display:block;border:0;width:100%;max-width:255px;height:auto;color:#e6bd77;font:700 19px/23px Georgia,'Times New Roman',serif">
</td><td class="gap" width="20">&nbsp;</td>
<td class="player" width="86" align="right" valign="middle">
<img src="${origin}/assets/the-violinist-email.png" width="86" alt="" style="display:block;border:0;width:100%;max-width:86px;height:auto">
</td></tr></table>
</td></tr>
<tr><td class="inside" style="padding:34px 36px 32px;text-align:left;overflow-wrap:anywhere;word-break:break-word;color:#f4efe6">
<p style="margin:0 0 12px;color:#dcb777;font:700 11px/16px ${font};letter-spacing:2px">${esc(section)}</p>
<h1 style="margin:0 0 16px;color:#fff3db;font:normal 37px/43px Georgia,'Times New Roman',serif;letter-spacing:-0.7px">${esc(title)}</h1>
<div class="copy" style="margin:0 0 ${detail ? 16 : action ? 24 : 0}px;color:#f4efe6;font:16px/25px ${font};white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word">${lines(body)}</div>
${detail ? `<p style="margin:0 0 24px;color:#f4ce8b;font:700 17px/25px ${font}">${lines(detail)}</p>` : ''}
${button}
${footnote}
</td></tr>
<tr><td class="foot" bgcolor="#1d1d1b" style="padding:16px 36px 24px;text-align:left;background-color:#1d1d1b;border-top:1px solid #403b32;overflow-wrap:anywhere;word-break:break-word">
${stop ? `<a href="${esc(stop)}" style="display:inline-block;padding:11px 0;color:#f4efe6;font:700 15px/22px ${font};text-decoration:underline">Unsubscribe from the newsletter</a><br>` : ''}
<a href="mailto:${support}" style="display:inline-block;padding:10px 0 14px;color:#e5bf7e;font:700 14px/21px ${font};text-decoration:underline;overflow-wrap:anywhere;word-break:break-word">${support}</a>
<p style="margin:0;color:#bfb9ac;font:12px/19px ${font}">${identity.map(lines).join('<br>')}</p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`
  return { subject, html, text }
}

export function confirmation(token: string) {
  return compose({
    confirmation: true,
    subject: 'Confirm your Apparition newsletter subscription',
    title: 'Confirm your subscription.',
    section: 'NEWSLETTER SIGNUP',
    preview: 'Your confirmation link is valid for 24 hours.',
    body: 'You asked to receive the Apparition Instruments newsletter. Open the link below and confirm on the next page within 24 hours.',
    action: { label: 'Confirm subscription', href: ticket('confirm', token) },
    note: 'If you didn’t sign up, you can ignore this email. If you need a fresh link, wait 15 minutes before requesting another.'
  })
}

export function welcome(token: string, offer: boolean, office: string) {
  const live = offer === true
  return compose({
    mailing: { token, office, receiptOnly: !live },
    subject: 'Welcome to the Apparition Instruments newsletter',
    title: 'Welcome to the workshop.',
    section: live ? 'FROM THE BENCH' : 'SUBSCRIPTION CONFIRMED',
    preview: live ? 'Save 10% on eligible items in your first website order.' : 'Your newsletter subscription is confirmed.',
    body: live ? 'Thanks for joining us. We’ll send occasional notes from the bench, with wiring tips, new parts and workshop news.' : 'Thanks for confirming your email. You’re now subscribed to the Apparition Instruments newsletter. You can unsubscribe below at any time.',
    ...(live ? {
      detail: 'Save 10% on eligible items in your first website order with APPARITION10.',
      action: { label: 'Shop with APPARITION10', href: origin + '/?ref=welcome' },
      note: 'Sign in with a verified account and shop in the same tab. We’ll check eligibility at checkout. If needed, enter APPARITION10 there. Delivery is excluded and the code can’t be combined with other offers.'
    } : {})
  })
}

export function issue(token: string, subject: string, body: string, office: string) {
  return compose({
    mailing: { token, office },
    subject, title: subject, body, section: 'FROM THE BENCH',
    preview: 'Workshop news from Apparition Instruments.'
  })
}
