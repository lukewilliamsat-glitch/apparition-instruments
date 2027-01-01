import{b as Q}from"./rs250-RL6JMUSX.mjs";import{a as K}from"./rs250-FRVIUNVU.mjs";var ee=`
 <div class="rp-head"><div><div class="rp-kicker">Wiring &amp; parts</div>
  <h2 id="rp-title">Your build <em>plan.</em></h2>
  <p class="rp-for"></p></div>
  <div class="wa-tools"><button type="button" id="wa-base">Set as original</button><a href="#rs-projects">Save project ↓</a><button type="button" class="rp-print">Print plan</button></div></div>
 <div class="wa-paper"></div>
 <p id="wa-baseline" role="status" hidden></p>
 <p class="rp-missing" role="status" hidden>There’s no validated diagram for this combination. Choose another setup to generate a parts list.</p>
 <div class="rp-body">
  <div class="rp-map">
   <div class="rp-bar"><span class="rp-kicker">Rear view</span><div class="rp-zooms">
    <button type="button" aria-label="Zoom out of wiring" data-zoom="-1">−</button>
    <button type="button" aria-label="Fit wiring to screen" data-zoom="0">Fit</button>
    <button type="button" aria-label="Zoom in on wiring" data-zoom="1">+</button>
   </div></div>
   <div class="rp-drawing" tabindex="0" role="region" aria-label="Wiring diagram. Zoom in and scroll, or use the connection list below.">
    <div class="rp-canvas" aria-hidden="true"></div>
    <p class="rp-wait" role="status">Drawing the circuit…</p>
   </div>
   <div class="rp-state"></div>
   <div class="rp-inspect">
    <div class="rp-bar"><label for="rp-wire" class="rp-kicker">Trace a connection</label><span class="rp-counter"></span></div>
    <div class="rp-picker">
     <button type="button" class="rp-prev" aria-label="Previous connection">←</button>
     <select id="rp-wire"><option>All connections</option></select>
     <button type="button" class="rp-next" aria-label="Next connection">→</button>
    </div>
    <div class="rp-read" aria-live="polite" aria-atomic="true"></div>
   </div>
   <div class="rp-open">
    <a class="rp-diagram" target="_blank" rel="noopener">Full diagram ↗</a>
    <a class="rp-guide" target="_blank" rel="noopener">Guided build ↗</a>
   </div>
  </div>
  <div class="rp-right">
   <div class="rp-parts">
    <div class="rp-bar"><h3>Parts list</h3><span class="rp-progress" role="status"></span></div>
    <p>Tick what you already have. Check fit and stock before ordering. Pickup values are estimates.</p>
    <details class="rp-shop">
     <summary>Find matching parts <span class="rp-count" aria-live="polite"></span></summary>
     <p>Tick parts you own in the checklist below. Choose a shaft length to compare available parts and compatible harnesses.</p>
     <div class="rp-shaft" role="group" aria-label="Filter audio pots by shaft length">
      <button type="button" data-shaft="all">All shafts</button>
      <button type="button" data-shaft="short">Short</button>
      <button type="button" data-shaft="long">Long</button>
     </div>
     <div class="rp-matches"></div>
    </details>
    <ul class="rp-list"></ul>
    <p class="rp-consume">Allow for hookup wire, solder and heat shrink. Reuse the bridge ground and shielding where fitted.</p>
    <div class="rp-actions">
     <button type="button" class="rp-copy">Copy remaining parts</button>
     <a class="rp-kit" target="_blank" rel="noopener">Review kit options ↗</a>
     <button type="button" class="rp-clear">Clear ticks</button>
    </div>
    <p role="status" class="rp-copied"></p>
    <textarea class="rp-plain" aria-label="Remaining parts" readonly hidden rows="6"></textarea>
    <p class="rp-note">Save a project to keep your list. Changing the parts list clears unsaved choices. Review your picks before adding to basket.</p>
   </div>
   <div class="rp-fit"><h3>Before you solder</h3>
    <details class="rp-gauge">
     <summary>Check pot clearance</summary>
     <p>Compare one mounting position to the dimensions on the pot drawing. Use millimetres throughout.</p>
     <div class="rp-measure">
      <strong>Thread reach</strong>
      <p>Include the top or plate, washers and nut in the stack. Exclude the knob shaft.</p>
      <label>Usable thread<input inputmode="decimal" autocomplete="off" aria-label="Usable thread in millimetres"></label>
      <label>Stack height<input inputmode="decimal" autocomplete="off" aria-label="Stack height in millimetres"></label>
      <output aria-live="polite"></output>
     </div>
     <div class="rp-measure">
      <strong>Behind the mounting face</strong>
      <p>Measure to the closed cover. Include the switch, bent leads and insulation in the depth required.</p>
      <label>Cavity space<input inputmode="decimal" autocomplete="off" aria-label="Cavity space in millimetres"></label>
      <label>Depth needed<input inputmode="decimal" autocomplete="off" aria-label="Depth needed in millimetres"></label>
      <output aria-live="polite"></output>
     </div>
     <button type="button" class="rp-erase">Clear measurements</button>
    </details>
    <ul><li>Check the mounting hole, bushing thread, shaft diameter, knob splines and space around adjacent pots.</li>
    <li class="rp-split">Allow room for the push/pull switch and check for separate coil leads and a shield.</li>
    <li>Confirm selector contacts, pickup lead colours and pot lugs on the actual parts. Unplug before checking continuity.</li></ul>
    <a href="/luthier-hub/will-a-replacement-guitar-pot-fit/" target="_blank" rel="noopener">Pot fit guide ↗</a>
   </div>
  </div>
  <div class="rp-paper"><h3>Connection schedule</h3><p>Pots viewed from behind with lugs down. Read left to right as 3, 2 (wiper), 1. Wire crossings without a junction do not connect.</p><ol></ol></div>
 </div>`;function l(n,c){let i=document.createElement(n);return c!==void 0&&(i.textContent=c),i}var V=n=>n.ends.map(c=>c.join(" · ")).join(" → "),te=n=>n.ends.map(c=>c[0].toLowerCase()).join(" → ");function re(n,c){n.innerHTML=ee,n.setAttribute("aria-labelledby","rp-title");let i=t=>n.querySelector(t),S=t=>[...n.querySelectorAll(t)],s=i(".rp-canvas"),T=i(".rp-drawing"),E=i(".rp-wait"),j=i(".rp-list"),C=i("#rp-wire"),U=i(".rp-read"),r,D="",h="",f,I,P,R,x=0,g=0,v=!1,w=!1,p=!1,d=Q(n,()=>r);function W(t=!1){let e=S(".rp-list input:checked").length,a=S(".rp-list input").length;i(".rp-progress").textContent=e===a&&e?"All lines checked":e+" / "+a+" checked",i(".rp-clear").disabled=!e,d.update(t===!0)}function X(){let t=JSON.stringify([r.instrument.family,r.rows]);if(d.invalidate(),D===t){d.update();return}D=t,j.replaceChildren();for(let e of r.rows){let a=l("li"),o=l("input"),A=l("label"),m=l("span");o.type="checkbox",o.addEventListener("change",W);let b=l("small");if(b.className="rp-choice",b.hidden=!0,m.append(l("strong",e.title),l("small",e.details),b),A.append(o,l("b",e.quantity+"×"),m),a.append(A),e.href){let u=l("a",e.action+" ↗");u.target="_blank",u.rel="noopener",u.href=e.href,u.setAttribute("aria-label",e.action+" "+e.title+" · "+e.details+" in a new tab"),a.append(u)}j.append(a)}W(!0)}function $(){let t=i(".rp-paper ol");t.replaceChildren(),C.replaceChildren(new Option("All connections",""));let e;r.wires.forEach((a,o)=>{e?.label!==a.group&&(e=l("optgroup"),e.label=a.group,C.append(e)),e.append(new Option(o+1+" · "+te(a),a.id)),t.append(l("li",V(a)))})}function _(t){g=Math.max(0,Math.min(4,t)),s.style.width=100+g*65+"%",i('[data-zoom="-1"]').disabled=!g,i('[data-zoom="1"]').disabled=g===4,F()}function F(){if(!p||!g){T.scrollTo(0,0);return}let e=(s.querySelector("[data-wire].rp-hot .wire-line")||s).getBoundingClientRect(),a=T.getBoundingClientRect();T.scrollBy(Math.round(e.left+e.width/2-a.left-a.width/2),Math.round(e.top+e.height/2-a.top-a.height/2))}function N(t){s.classList.toggle("rp-active",!!t);for(let e of s.querySelectorAll("[data-wire]"))e.classList.toggle("rp-hot",e.dataset.wire===t?.id);for(let e of s.querySelectorAll("[data-terminal]"))e.classList.toggle("rp-hot",!!t?.refs.includes(e.dataset.terminal));for(let e of s.querySelectorAll("[data-component]"))e.classList.toggle("rp-hot",!!t?.refs.some(a=>a.startsWith(e.dataset.component+".")))}function k(t){if(!r)return;let e=r.wires.findIndex(o=>o.id===t),a=r.wires[e];h=C.value=a?.id||"",i(".rp-counter").textContent=a?e+1+" / "+r.wires.length:r.wires.length+" links",a?U.replaceChildren(l("strong",V(a)),l("p",a.hint)):U.replaceChildren(l("p","Choose a wire on the drawing or step through the list. With pot lugs pointing down, read 3, 2 (wiper), 1 from left to right.")),N(a),F()}function Z(t){let e=r.wires.length,a=r.wires.findIndex(o=>o.id===h);k(r.wires[a<0?t>0?0:e-1:(a+t+e)%e].id)}let H=!0,q=!1,y=null;function G(){clearTimeout(R),f?.terminate(),f=null,q=!1}function z(){x++,clearTimeout(P),y=null}function O(t,e){if(!(t!==x||v||!r)){if(L=!1,i(".rp-print").disabled=!1,!e){E.textContent="Drawing unavailable here. Open the full diagram below.";return}s.innerHTML=e;for(let a of s.querySelectorAll("[tabindex]"))a.removeAttribute("tabindex");p=!0,E.hidden=!0,N(r.wires.find(a=>a.id===h)),F()}}async function M(){if(G(),H=!1,v||!r||!w&&!L||p)return;let t=x;clearTimeout(P),y=null;try{let{planDrawing:e}=await import("/workshop/studio/plan-drawing.mjs?v=74a");t===x&&O(t,e(r.instrument))}catch{O(t,"")}}function J(){if(!(!y||q||!w&&!L||v)){if(!H){M();return}try{f||(f=new Worker(new URL("./plan-drawing.mjs?v=74a",import.meta.url),{type:"module"}),f.onmessage=t=>{clearTimeout(R),q=!1,O(t.data.serial,t.data.svg),J()},f.onerror=t=>{t.preventDefault(),M()}),q=!0,f.postMessage(y),y=null,R=setTimeout(M,8e3)}catch{M()}}}function B(){!w&&!L||!r||v||p||(z(),P=setTimeout(()=>{y={serial:x,instrument:r.instrument},J()},110))}let L=!1;n.addEventListener("studio:draw",()=>{p||(L=!0,B())});function Y(t){if(v)return;let e;try{e=K(t)}catch{d.invalidate(),d.clearFit(),z(),r=null,D="",h="",p=!1,s.replaceChildren(),j.replaceChildren(),i(".rp-body").hidden=!0,i(".rp-print").hidden=!0,i(".rp-missing").hidden=!1,i(".rp-for").textContent="";for(let o of[".rp-guide",".rp-diagram",".rp-kit"])i(o).removeAttribute("href");return}let a=r?.key!==e.key;r?.instrument.family!==e.instrument.family&&d.clearFit(),r?.title!==e.title&&d.invalidate(),r=e,i(".rp-diagram").href=r.diagram,i(".rp-guide").href=r.guided,a&&(z(),p=!1,i(".rp-print").disabled=!0,s.replaceChildren(),E.hidden=!1,E.textContent="Drawing the circuit…",i(".rp-missing").hidden=!0,i(".rp-body").hidden=!1,i(".rp-print").hidden=!1,i(".rp-kit").hidden=!r.kit,r.kit?i(".rp-kit").href=r.kit:i(".rp-kit").removeAttribute("href"),i(".rp-split").hidden=!r.instrument.switching,i(".rp-for").textContent=r.title,i(".rp-state").textContent=r.state,X(),$(),k(h),_(0),B())}return s.addEventListener("click",t=>{if(!r||!p)return;let e=t.target.closest("[data-wire],[data-component],[data-terminal]");if(!e){k("");return}let{wire:a,component:o,terminal:A}=e.dataset;if(a){k(a===h?"":a);return}let m=r.wires.filter(b=>b.refs.some(u=>A?u===A:u.startsWith(o+".")));m.length&&k(m[(m.findIndex(b=>b.id===h)+1)%m.length].id)}),S("[data-zoom]").forEach(t=>t.addEventListener("click",()=>_(+t.dataset.zoom?g+ +t.dataset.zoom:0))),C.addEventListener("change",()=>k(C.value)),i(".rp-next").addEventListener("click",()=>Z(1)),i(".rp-prev").addEventListener("click",()=>Z(-1)),i(".rp-print").addEventListener("click",()=>window.print()),i(".rp-clear").addEventListener("click",()=>{for(let t of S(".rp-list input"))t.checked=!1;W()}),typeof IntersectionObserver=="function"?(I=new IntersectionObserver(t=>{w=t[t.length-1].isIntersecting,w&&!p&&B()},{rootMargin:"500px 0px"}),I.observe(T)):w=!0,Y(c),{update:Y,parts:d,read:()=>r,destroy(){v=!0,d.destroy(),d.invalidate(),I?.disconnect(),z(),G(),n.replaceChildren(),n.removeAttribute("aria-labelledby")}}}export{re as a};
