from pathlib import Path
import sys,shutil,re,html
root=Path(sys.argv[1]); src=Path(__file__).parent
art=root/'collection/art'; art.mkdir(exist_ok=True)
for p in [*src.glob('*.svg'),src/'potentiometer-standard.png']:shutil.copyfile(p,art/p.name)
shutil.copyfile(src/'physical.mjs',root/'collection/physical.mjs')
p=root/'collection/design.mjs'
s=p.read_text().replace('function drawing(p,small=false){',"""function drawing(p,small=false){
 const file=illustration(p.category,p.specs,!p.id&&!p.specs);
 if(!file)return schematic(p,small);
 const fig=el('div','drawing physical'),art=el('span','cutout');
 art.style.backgroundImage='url("/collection/art/'+file+'")';art.setAttribute('aria-hidden','true');fig.append(art);
 if(!small){const s=p.specs||{};fig.append(el('span','',[s.Resistance||s.Capacitor,s.Resistor,s.Topology].filter(Boolean).join(' · ')),el('small','','Illustration · not to scale'))}
 return fig;
}
function schematic(p,small=false){""")
a=s.index(' if(img&&drawing(p))');b=s.index(' if(spec.children',a)
s=s[:a]+""" if(img&&drawing(p)){const panel=el('section');panel.append(el('h2','','Illustration · Fig. 02'),drawing(p));tech.append(panel)}
 if(p.category==='treble-bleeds'){
  const diagram=schematic(p);
  if(diagram){const panel=el('section');panel.append(el('h2','','Circuit schematic'),diagram);tech.append(panel)}
 }
"""+s[b:]
s=s.replace("if(!parallel&&s.Topology!=='Capacitor only')return null;", "const series=illustration(c,s)==='treble-bleed-kinman-series-rc.svg';if(!parallel&&!series&&s.Topology!=='Capacitor only')return null;").replace("if(!parallel)path=", "if(series)path='M12 75H56M56 53V97M70 53V97M70 75H90L97 64L109 86L121 64L133 86L145 64L152 75H208';else if(!parallel)path=")
p.write_text("import {illustration} from './physical.mjs';\n"+s)
p=root/'products/app.mjs';s=p.read_text().replace('load=refreshCatalogue','load=()=>catalogue.length?catalogue:refreshCatalogue()').replace('try{await load();','try{const pendingOptions=Promise.resolve().then(loadOptions).catch(()=>[]);await load();').replace('[Promise.resolve().then(loadOptions).catch(()=>[]),','[pendingOptions,');p.write_text(s)
for p in [p,root/'components/components.mjs']:p.write_text(p.read_text().replace('v=workshopB','v=workshopC'))
for p in (root/'products').rglob('index.html'):
 s=p.read_text()
 if 'id="product-status"' not in s:continue
 title=html.escape(html.unescape(re.search(r'<title>(.*?) \|',s)[1]))
 skeleton='<div class="wc-pending" role="status"><div class="wc-mount" aria-hidden="true"></div><div><small>WORKSHOP COLLECTION</small><h1>'+title+'</h1><p>Checking current price and availability…</p></div></div>'
 s=s.replace('<main id="main"',skeleton+'<main hidden id="main"',1).replace('</head>','<link rel="modulepreload" href="/products/app.mjs?build=coronation122"></head>')
 p.write_text(s)
for d in ['products','components']:
 for p in (root/d).rglob('index.html'):p.write_text(p.read_text().replace('design.css?v=workshopB','design.css?v=workshopC'))
p=root/'collection/design.css'
p.write_text(p.read_text()+"""
#main.wc .physical>.cutout{display:block;width:100%;height:clamp(120px,17vw,215px);background-size:contain;background-repeat:no-repeat;background-position:center}
#main.wc .tabs .cutout,#main.wc .product-related .cutout{height:auto;aspect-ratio:1}
#main.wc .product-visual:has(.physical){background-color:#eee6d7}
.wc-pending{box-sizing:border-box;min-height:58vh;display:grid;align-items:center;grid-template-columns:1.08fr 1fr;gap:4%;padding:4vw 5%;color:#221e19;background:#f4eee3}
.wc-pending h1{font:clamp(38px,5vw,85px)/1 Workshop,Impact,sans-serif;margin:.2em 0}
.wc-pending small{font:12px monospace;letter-spacing:.14em}
.wc-mount{aspect-ratio:1.43;background:linear-gradient(90deg,#86764b14 1px,transparent 1px),linear-gradient(#86764b14 1px,transparent 1px);background-size:24px 24px}
.wc-pending~main[hidden],.wc-pending:has(~main:not([hidden])),.wc-pending~p[role=status]{display:none!important}
@media(max-width:899px){.wc-pending{grid-template-columns:1fr;padding:24px 16px}}
""")
