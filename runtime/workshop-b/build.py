from pathlib import Path
import sys,shutil
base=Path(sys.argv[1])
for n in ['design.css','design.mjs']:
 shutil.copy(Path(__file__).with_name(n),base/'collection'/n)
for p in [base/'products/app.mjs',base/'components/components.mjs']:
 s=p.read_text().replace('detail(root,product,category);','detail(root,product,category,alternatives,money);')
 assert "collection/design.mjs'" in s
 p.write_text(s.replace("collection/design.mjs'","collection/design.mjs?v=workshopB'"))
for d in ['components','products']:
 for p in (base/d).rglob('index.html'):
  s=p.read_text()
  if '/collection/design.css"' in s:
   p.write_text(s.replace('<link rel="stylesheet" href="/collection/design.css"','<link rel="preload" href="/collection/display.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/collection/design.css?v=workshopB"'))
