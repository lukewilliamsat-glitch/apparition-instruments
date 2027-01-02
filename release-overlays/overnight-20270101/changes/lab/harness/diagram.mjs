// Top-view control legend. Deliberately no terminal or drilling coordinates.
export function mapDiagram(settings,circuits){
 const vol=[0,'VOL',circuits[0].volPot],tone=[1,'TONE',circuits[0].tonePot],second=[2,'TONE 2',circuits[1].tonePot];
 const marks=settings.layout==='dual'?[[vol,134,72,'NECK'],[tone,310,72],[[2,'VOL',circuits[1].volPot],134,182,'BRIDGE'],[[3,'TONE',circuits[1].tonePot],310,182]]:
 settings.layout==='master'?[[vol,142,122],[tone,310,122]]:settings.layout==='volume'?[[vol,222,122]]:[[vol,75,122],[tone,223,122],[second,371,122]];
 const dial=([[i,label,ohms],x,y,pos])=>`<g transform="translate(${x} ${y})">
 ${pos?`<text x="-61" text-anchor="end" fill="#bde7d9" font-size="14" y="5">${pos}</text>`:''}
 <circle r="43" fill="#080c0a" stroke="#756a52"/><circle r="36" fill="url(#brass)" stroke="#fcdb96"/>
 <circle r="33" fill="none" stroke="#584321" stroke-dasharray="1.25 2.85" stroke-width="3"/>
 <circle r="28" fill="#21251e" stroke="#73562f"/><path d="M0 -26v7" stroke="#ffe6b2" stroke-width="3" transform="rotate(125)"/>
 <text fill="#fff6dc" y="4" font-size="${ohms>999?11:13}" text-anchor="middle">${ohms}k</text>
 <text fill="#b8bcad" y="17" text-anchor="middle" font-size="9">${label}</text></g>`;
 const caps=circuits.map((c,i)=>{
  if(!c.cap||settings.layout==='volume'||i&& !['dual','split'].includes(settings.layout))return '';
  const [x,y]=settings.layout==='dual'?[220,72+i*110]:[settings.layout==='split'?145+148*i:224,57];
  return `<g transform="translate(${x} ${y})"><path stroke="#c6bfa9" stroke-width="2" d="M-37 0H37"/>
   <rect x="-26" y="-11" width="52" height="22" rx="9" fill="#da7d40" stroke="#f8b96f"/>
   <path d="M-18 -7h34" stroke="#ffbc78" stroke-linecap="round" stroke-width="2"/>
   <text fill="#23140d" text-anchor="middle" y="5" font-size="11">${c.cap}n</text></g>`
 }).join('');
 return `<svg viewBox="0 0 446 250" role="img" aria-label="Control positions and nominal values" font-family="Jet,monospace">
 <defs><linearGradient id="brass" x2="1" y2="1"><stop stop-color="#fff1c2"/><stop offset=".45" stop-color="#a47d40"/><stop offset=".68" stop-color="#f2c47e"/><stop offset="1" stop-color="#675133"/></linearGradient>
 <pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r=".8" fill="#768165" opacity=".45"/></pattern></defs>
 <rect width="446" height="250" fill="url(#grid)"/>
 <path d="M14 25V14h11m396 0h11v11M14 225v11h11m396 0h11v-11" stroke="#ac9774" fill="none"/>
 ${marks.map(dial).join('')}${caps}
 <text x="223" y="236" fill="#bcb7a6" text-anchor="middle" font-size="10" letter-spacing="2">CONTROL KEY · kΩ / nF</text></svg>`
}
