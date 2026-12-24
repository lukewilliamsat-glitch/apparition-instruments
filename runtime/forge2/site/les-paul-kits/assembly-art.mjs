// A rear-view parts illustration. Terminal choices come from the same circuit
// as the full drawing. Pickup, switch and jack leads belong on that drawing.
const defs = `
  <linearGradient id="lp-rim" x2=".8" y2=".9">
    <stop stop-color="#f4efe1"/><stop offset=".15" stop-color="#747067"/>
    <stop offset=".3" stop-color="#dedcd4"/><stop offset=".55" stop-color="#43423c"/>
    <stop offset=".71" stop-color="#85817c"/><stop offset=".88" stop-color="#faf8ed"/>
    <stop offset="1" stop-color="#514f4a"/>
  </linearGradient>
  <linearGradient id="lp-face" x2=".7" y2="1">
    <stop stop-color="#77776d"/><stop offset=".28" stop-color="#a29f94"/>
    <stop offset=".5" stop-color="#ede9df"/><stop offset=".65" stop-color="#bcbcb4"/>
    <stop offset="1" stop-color="#7f7c73"/>
  </linearGradient>
  <linearGradient id="lp-film" x2=".04" y2="1">
    <stop stop-color="#781e0b"/><stop offset=".06" stop-color="#ed6336"/>
    <stop offset=".17" stop-color="#ff9660"/><stop offset=".35" stop-color="#f96535"/>
    <stop offset=".72" stop-color="#d5421f"/><stop offset=".88" stop-color="#a42a0e"/>
    <stop offset="1" stop-color="#661f10"/>
  </linearGradient>
  <linearGradient id="lp-brass" x2=".18" y2="1">
    <stop stop-color="#674022"/><stop offset=".18" stop-color="#cca15c"/>
    <stop offset=".45" stop-color="#fee6a5"/><stop offset=".68" stop-color="#d2a054"/>
    <stop offset="1" stop-color="#6c4626"/>
  </linearGradient>
  <radialGradient id="lp-solder" cx=".34" cy=".26" r=".73">
    <stop stop-color="white"/><stop offset=".25" stop-color="#d0d0c9"/>
    <stop offset=".53" stop-color="#999790"/><stop offset=".65" stop-color="#57574f"/>
    <stop offset=".86" stop-color="#292a27"/><stop offset="1" stop-color="#a29e95"/>
  </radialGradient>
  <pattern id="lp-brush" width="4" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-34)">
    <path stroke="#fff" stroke-width=".8" d="M0 0H4"/><path stroke="#393834" stroke-width=".45" d="M0 2H4"/>
  </pattern>
  <g id="lp-lug">
    <path d="M45 -8H92Q102 -8 102 0T92 8H45Z" fill="url(#lp-brass)" stroke="#5d401f"/>
    <circle cx="66" r="5" fill="url(#lp-rim)" stroke="#50341e"/>
    <path d="M82 -5H93A5 5 0 0 1 93 5H82Z" fill="#5d3921" stroke="#faf1cd"/>
    <circle cx="92" r="3.7" fill="#ded4bf"/>
  </g>
  <g id="lp-shell">
    <rect x="24" y="-47" width="54" height="94" rx="9" fill="#7a4025" stroke="#492717" stroke-width="2"/>
    <rect x="24" y="-44" width="51" height="88" rx="7" fill="#a35333" stroke="#d7865b"/>
    <use xlink:href="#lp-lug" y="-31"/><use xlink:href="#lp-lug"/><use xlink:href="#lp-lug" y="31"/>
    <circle cy="4" r="60" fill="#35332c"/><circle r="60" fill="url(#lp-rim)" stroke="#5c574e"/>
    <circle r="55" fill="url(#lp-face)" stroke="#e5e3df" stroke-width="1.4"/>
    <circle r="54" fill="url(#lp-brush)" opacity=".42"/>
    <circle r="51.5" fill="none" stroke="#383329" stroke-opacity=".38"/>
    <circle r="47" fill="none" stroke="#565248" stroke-width="3" stroke-dasharray="3 4.38"/>
    <path d="M-46 -38A59 59 0 0 1 36 -46" stroke="white" opacity=".72" stroke-width="2" fill="none"/>
    ${[45,135,225,315].map(angle=>`<rect transform="rotate(${angle})" x="-7" y="-60" width="14" height="8" rx="2" stroke="#6d6960" fill="url(#lp-rim)"/>`).join('')}
  </g>
  <g id="lp-cap">
    <rect x="-67" y="-28" width="134" height="56" rx="12" fill="url(#lp-film)" stroke="#812209" stroke-width="1.5"/>
    <path d="M-64 17V-16Q-64 -24 -54 -24H49" stroke="#ff9a69" stroke-width="2.5" fill="none"/>
    <path d="M-56 25H54Q64 25 64 13V-12" stroke="#8a2108" stroke-width="4" fill="none"/>
  </g>
  <circle id="lp-joint" r="8.5" fill="url(#lp-solder)" stroke="#6c6659"/>
  <g id="lp-bleed">
    <path d="M0 0H18V31H0" stroke="#524c45" stroke-width="5" fill="none"/>
    <path d="M0 -1H18V30H0" stroke="#e1ddd1" stroke-width="2" fill="none"/>
    <rect x="7" y="-4" width="22" height="39" rx="7" fill="#282723" stroke="#0c0d09"/>
    <path d="M11 -1V30" stroke="#75766d" stroke-width="3"/>
    <path d="M7 4H29M7 27H29" stroke="#d2b16f" stroke-width="3"/>
  </g>`;

const solder = (x,y)=>`<use xlink:href="#lp-joint" x="${x}" y="${y}"/>`;
function cable(path) {
  return `<g fill="none" stroke-linecap="round">
    <path d="${path}" stroke="#362819" stroke-opacity=".22" stroke-width="12" transform="translate(2 5)"/>
    <path d="${path}" stroke="#1f1e1a" stroke-width="10"/>
    <path d="${path}" stroke="#777063" stroke-width="8" stroke-dasharray="1 4" stroke-linecap="butt"/>
    <path d="${path}" stroke="#b7b2a2" stroke-opacity=".47" stroke-width="2" transform="translate(0 -2)"/>
  </g>`;
}
function lead(path) {
  return `<g fill="none" stroke-linecap="round">
    <path d="${path}" stroke="#645849" stroke-width="6"/>
    <path d="${path}" stroke="#eae6dc" stroke-width="3" transform="translate(0 -1)"/>
  </g>`;
}

export const centres = {Volume:140, Cap:345, Tone:550};
export const channels = {neck:104, bridge:294};

function row(channel, circuit) {
  const connection = id=>circuit.connections.find(edge=>edge.id===channel+id);
  // Viewed from the rear, the two banks face opposite directions.
  const offsets = {lug1:-31, lug2:0, lug3:31};
  const volume = offsets[connection('ToneFeed').from.split('.')[1]];
  const tone = -offsets[connection('ToneCap').to.split('.')[1]];
  const ground = -offsets[connection('ToneGround').from.split('.')[1]];
  const edge = channel==='neck' ? -1 : 1;
  const link = `M115 ${edge*33} Q109 ${edge*81} 159 ${edge*81} H516 Q555 ${edge*81} 556 ${edge*39}`;
  return `<g transform="translate(0 ${channels[channel]})">
    <text x="35" y="0" transform="rotate(-90 35 0)" fill="#655238" letter-spacing="2" font-size="19">${channel.toUpperCase()}</text>
    <g class="lp-shade">
      <use xlink:href="#lp-shell" x="140"/><use xlink:href="#lp-shell" transform="translate(550) scale(-1 1)"/>
    </g>
    ${cable(link)}${solder(115,edge*33)}${solder(556,edge*39)}
    ${lead('M232 -31Q206 -44 178 -19')}${solder(232,-31)}${solder(178,-19)}
    ${lead(`M458 ${ground}Q475 ${ground-8} 513 ${ground-6}`)}${solder(458,ground)}${solder(513,ground-6)}
    ${lead(`M232 ${volume}C259 ${volume} 263 10 286 10 M404 10 C428 10 436 ${tone} 458 ${tone}`)}
    ${connection('BleedIn')?'<use xlink:href="#lp-bleed" x="232"/>':''}
    ${solder(232,volume)}${solder(458,tone)}
    ${connection('BleedIn')?solder(232,0):''}
    <use xlink:href="#lp-cap" transform="translate(345 10)" class="lp-shade"/>
    <g fill="#39362e" font-size="17" font-weight="bold">
      <text x="140" y="-4">VOL</text><text x="550" y="-4">TONE</text>
      <text x="140" y="16" data-resistance=""/><text x="550" y="16" data-resistance=""/>
    </g>
    <text x="345" y="17" font-weight="bold" font-size="20" fill="#330f06" data-cap="${channel}"/>
  </g>`;
}
export function assemblyArt(circuit) {
  return `<svg viewBox="0 0 690 398" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true" text-anchor="middle" font-family="monospace">
    <defs>${defs}</defs>
    <g stroke="#977541" stroke-opacity=".48" fill="none" stroke-dasharray="8 5 2 5">
      <path d="M54 104H656M54 294H656M140 8V390M550 8V390"/>
      ${Object.values(channels).map(y=>`<circle cx="140" cy="${y}" r="72"/><circle cx="550" cy="${y}" r="72"/>`).join('')}
    </g>
    ${row('neck', circuit)}${row('bridge', circuit)}
    ${cable('M588 122C659 139 659 260 588 276')}${solder(588,122)}${solder(588,276)}
  </svg>`;
}
