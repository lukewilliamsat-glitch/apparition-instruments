from pathlib import Path
import sys
root=Path(sys.argv[1])
p=root/'collection/design.mjs'
s=p.read_text(); old="art.style.backgroundImage='url(\"/collection/art/'+file+'\")';"; assert s.count(old)==1
p.write_text(s.replace(old,old+"art.style.setProperty('--physical-art',art.style.backgroundImage);"))
p=root/'collection/design.css'
p.write_text(p.read_text()+'''
/* Workshop D: context-aware transparent ink and aligned technical plates. */
#main.wc .component-detail-image .drawing.physical{box-sizing:border-box;display:grid;grid-template-rows:minmax(0,1fr) auto auto;align-items:center;height:100%;width:86%;padding:24px 0 9px;min-height:0}
#main.wc .component-detail-image .physical>.cutout{display:block;height:100%;min-height:0;background-size:contain}
#main.wc .component-detail-image .physical>span:not(.cutout){font-size:11px;line-height:1.3}
#main.wc .component-detail-image .physical>small{font-size:9px;line-height:1.2;margin:4px 0 0}
#main.wc .component-detail-image .physical>.cutout{filter:brightness(0) invert(.86)}
@supports (mask-image:url('x.svg')){
 #main.wc :is(.component-detail-image,.tabs,.band) .physical>.cutout{background-image:none!important;background-color:currentColor;mask:var(--physical-art) center/contain no-repeat;filter:none}
}
#main.wc .product-related .physical>.cutout{display:block;height:auto;aspect-ratio:1}
#main.wc .technical>section:has(>.physical)>.drawing,#main.wc .technical>section:has(>.physical)+section>.drawing{box-sizing:border-box;display:grid;grid-template-rows:minmax(0,1fr) auto auto;align-items:center;height:clamp(280px,24vw,340px);padding:18px 12px 14px;min-width:0}
#main.wc .technical>section:has(>.physical)>.drawing>.cutout,#main.wc .technical>section:has(>.physical)+section>.drawing>svg{height:100%;max-height:none;min-height:0;width:100%}
#main.wc .technical>section:has(>.physical)>.drawing>span:not(.cutout){font-size:12px;line-height:1.4}
#main.wc .technical>section:has(>.physical)>.drawing>small,#main.wc .technical>section:has(>.physical)+section>.drawing>small{margin:8px 0 0;line-height:1.3}
@media(min-width:1060px){#main.wc .technical:has(>section>.physical):has(>section+section>.drawing){grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:600px){#main.wc .list .component-detail-image .physical>.cutout{display:block}#main.wc .list .component-detail-image .physical{padding:20px 0 7px}#main.wc .list .component-detail-image .physical>span:not(.cutout){display:none}}
''')
for p in [root/'products/app.mjs',root/'components/components.mjs']:
 s=p.read_text(); assert s.count('v=workshopC')==1; p.write_text(s.replace('v=workshopC','v=workshopD'))
for folder in ['products','components']:
 for p in (root/folder).rglob('index.html'):
  s=p.read_text(); t=s.replace('design.css?v=workshopC','design.css?v=workshopD')
  if t!=s:p.write_text(t)
p=root/'storefront/entry.mjs'
s=p.read_text(); replacements={'../components/components.mjs?v=p11&build=0f4b82d6f618ecc7e661c3b3ff13ca1b58b66ca4':'../components/components.mjs?v=p11&build=workshopD','../products/app.mjs?build=coronation122':'../products/app.mjs?build=workshopD'}
for old,new in replacements.items():
 assert s.count(old)==1; s=s.replace(old,new)
p.write_text(s)
import re
for folder in ['products','components']:
 for p in (root/folder).rglob('index.html'):
  s=p.read_text()
  if 'design.css?v=workshopD' not in s: continue
  t=re.sub(r'(storefront/entry\.mjs\?build=)[^"\s]+',r'\g<1>workshopD',s).replace('/products/app.mjs?build=coronation122','/products/app.mjs?build=workshopD')
  if t!=s:p.write_text(t)
