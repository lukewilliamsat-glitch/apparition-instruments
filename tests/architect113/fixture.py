from pathlib import Path
import sys
root=Path(sys.argv[1])
model=(root/'wiring-generator/model.mjs').read_text()
line=next(line for line in model.splitlines() if line.startswith('import {builderURL}'))
(root/'wiring-generator/model.fixture.mjs').write_text(model.replace(line,"const builderURL=()=>'';"))
# These two adapters exist only in the disposable test directory, after sealing.
(root/'les-paul-kits/config.mjs').write_text("""
export const defaults={wiring:'50s',pots:'CTS',shaft:'short',caps:'mixed',neckCap:'neck',bridgeCap:'bridge',bleed:'none'};
export const normaliseKit=value=>({...defaults,...value,bleed:value.wiring==='50s'?'none':value.bleed||'none'});
const pot={id:'fixture-cts',category:'potentiometers',manufacturer:'CTS',specs:{Shaft:'Short'}};
const neck={component:{id:'fixture-715',category:'capacitors',manufacturer:'CDE',specs:{Value:'0.022 µF',Voltage:'600V',Series:'715P',Tolerance:'±5%'}}};
const bridge={component:{id:'fixture-225',category:'capacitors',manufacturer:'CDE',specs:{Value:'0.047 µF',Voltage:'200V',Series:'225P',Tolerance:'±10%'}}};
export const resolvedPotentiometer=state=>({component:{...pot,manufacturer:state.pots}});
export const toneCaps=state=>({neck:state.neckCap==='bridge'?bridge:neck,bridge:state.bridgeCap==='neck'?neck:bridge});
""")
(root/'les-paul-kits/diagram.mjs').write_text("""
import {makeCircuit} from '../wiring-generator/model.fixture.mjs';
export const circuitForKit=(state)=>makeCircuit({guitar:'les-paul',wiring:state.wiring,bleed:state.bleed==='none'?'none':'duncan'});
""")
(root/'wiring-generator/session.mjs').write_text("export const readGeneratorURL=()=>({state:{}});")
(root/'fixture.html').write_text("""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/architect113/viewer.css"><style>body{background:#111;color:white;font-family:Arial;margin:24px}.circuit-card{max-width:1200px}svg{width:100%;height:300px}select{padding:12px}#purchase{padding:12px}</style>
<form id="kit-options"><label>Wiring <select name="wiring"><option>50s</option><option>60s</option><option>modern</option></select></label><label>Pots <select name="pots"><option>CTS</option><option>Alpha</option></select></label><input name="shaft" value="short"><input name="caps" value="mixed"><label>Neck <select name="neckCap"><option>neck</option><option>bridge</option></select></label><label>Bridge <select name="bridgeCap"><option>bridge</option><option>neck</option></select></label><label>Bleed <select name="bleed"><option>none</option><option>duncan</option></select></label></form>
<button id="purchase" type="button">Add to basket · £59.99</button><div id="live-preview" class="circuit-card"><div class="circuit-title">Your live circuit</div><div class="kit-view-controls">Existing 2D controls</div><div id="diagram-scroll"><div id="diagram-mount"></div></div></div>
<script type="module">
import {circuitForKit} from '/les-paul-kits/diagram.mjs';
const form=document.querySelector('form');
function paint(){const circuit=circuitForKit(Object.fromEntries(new FormData(form)));document.querySelector('#diagram-mount').innerHTML='<svg id="live-diagram"><text y="20">Existing 2D circuit</text>'+circuit.connections.map(edge=>'<g data-wire="'+edge.id+'"><title>'+edge.from+' → '+edge.to+'</title></g>').join('')+'</svg>';}
form.addEventListener('change',paint);paint();
</script><script type="module" src="/architect113/entry.mjs"></script></html>""")
