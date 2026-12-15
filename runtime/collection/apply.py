from pathlib import Path
import shutil,re,json
base=Path('wc')
src=Path(__file__).parent
out=base/'collection'
out.mkdir(exist_ok=True)
for name in ['design.css','design.mjs']:
 shutil.copy(src/name,out/name)
def patch(path,before,after):
 p=base/path
 s=p.read_text()
 assert before in s and after not in s
 p.write_text(s.replace(before,after,1))
patch('components/components.mjs','const status=',"import {collection} from '../collection/design.mjs';\nconst status=")
with (base/'components/components.mjs').open('a') as f:f.write('\ncollection(catalogue,categories);\n')
patch('products/app.mjs','const element=',"import {detail} from '../collection/design.mjs';\nconst element=")
patch('products/app.mjs',' root.hidden=false;', ' detail(root,product,category,alternatives,money);\n root.hidden=false;')
for row in json.loads((src/'pages.json').read_text()):
 path=base/'products'/row['slug']/'index.html'
 if not path.exists():
  import html
  path.parent.mkdir(exist_ok=True)
  s=(base/'products/index.html').read_text().replace('<meta name="robots" content="noindex,follow">','').replace('Component details |',html.escape(row['name'])+' |').replace('href="https://apparitioninstruments.co.uk/products/"','href="https://apparitioninstruments.co.uk/products/'+row['slug']+'/"')
  path.write_text(s)
for p in [*(base/'components').rglob('index.html'),*(base/'products').rglob('index.html')]:
 s=p.read_text()
 if 'id="product-status"' in s or 'id="component-status"' in s:
  p.write_text(s.replace('</head>','<link rel="preload" href="/collection/display.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/collection/design.css"></head>'))


