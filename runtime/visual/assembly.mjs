import {writeFileSync} from 'node:fs';
import {componentArtwork,artworkStyle} from '../../static/electronics/presentation/component-artwork.mjs';
// An exploded layout, with no conductors or terminal map. Never used for installation.
const part=(type,value,x,y,s)=>`<g transform="translate(${x} ${y})">${componentArtwork({type,value},{detail:'compact',mode:'editorial',scale:s})}</g>`;
const col=(x,title)=>`<g transform="translate(${x} 0)"><text y="30">${title} VOLUME</text>
${part('pot','',0,33,1.04)}${part('capacitor','',0,222,1.65)}<text y="225" class="mark">TONE CAP</text>
${part('pot','',0,256,1.04)}<text y="440">${title} TONE</text></g>`;
writeFileSync('static/visual/assembly.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 460" data-artwork-system="v2"><title>Les Paul harness component layout study</title>
<style>${artworkStyle} text{font:600 13px monospace;letter-spacing:2px;fill:#e3c589;text-anchor:middle}.mark{font-size:10px;letter-spacing:1px;fill:#fff3d4}.board{fill:#976341}.lug-hole{fill:#111!important}</style>
<path d="M310 45V410M55 222H105M515 222H565" stroke="#706044" stroke-dasharray="3 7"/>${col(173,'NECK')}${col(447,'BRIDGE')}</svg>`)

