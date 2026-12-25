"""Release checks. Run with WORK/site, optionally --http and/or --visual.
The optional HTTP checks bind to loopback only. No app or API is executed.
--visual compares image data with Pillow. It is not a layout or browser test.
"""
import argparse, http.client, http.server, runpy, threading
from pathlib import Path
from urllib.parse import urlsplit

qa=runpy.run_path(str(Path(__file__).with_name('routes-0045.py')))
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('root',type=Path)
parser.add_argument('--http',action='store_true')
parser.add_argument('--visual',action='store_true')
opts=parser.parse_args()
root=opts.root.resolve()
report=qa['audit'](root)
print(report['summary'])
assert not report['errors'],report['errors']
pages=report['pages']
assert len(pages)>=127 and report['summary']['dispatch']==20
assert not report['summary']['unused_hints']
assert report['summary']['disabled_manifest_refs']==2
known={('/admin/marketplace/index.html','product-mappings'),('/admin/herald/index.html','amplify')}
for source,target,slug in report['fragments']:
    assert (target,slug) in known,(source,target,slug)
    if slug=='product-mappings':
        code=(root/'admin/marketplace/workspace.mjs').read_text()
        assert "'Product mappings'" in code and 'slug(x)===url.hash.slice(1)' in code
    else:
        code=(root/'admin/herald/entry.mjs').read_text()
        assert "amplify:'Campaigns'" in code and "win.location.hash==='#'+k" in code
for route in ['/', '/circuit-forge/', '/account/']:
    row=pages[route+'index.html']
    assert not any('backend/component-data.mjs' in u for u in row['eager']),route
    assert any('backend/component-data.mjs' in u for u in row['conditional']),route
for page,row in pages.items():
    if page.startswith(('/components/','/products/')):
        assert row['dispatch'] and row['dispatch'][0] in row['preloads']
    if page.startswith('/admin/'):
        assert not set(row['admin']) & set(row['preloads']),page
home=pages['/index.html']
assert not any('scene.bundle' in u or 'forge-scenes' in u for u in home['resources'])
assert any('/assets/bleed115d/scene.bundle.mjs' in u for u in home['conditional'])
assert '/monolith/forge.mjs' in home['conditional']
logo='/visual/ascension/fb60bdcd5d1d0c5b/apparition-logo.webp'
png='/assets/apparition-logo.png'
fallbacks=0
for page in ['/404.html','/admin/index.html','/admin/orders/index.html','/admin/orders/build-sheet/index.html',
             '/admin/wiring-kit-master/index.html','/admin/email-preview/index.html']:
    assert logo in pages[page]['images'] and png not in pages[page]['resources'],page
    markup=(root/page[1:]).read_text()
    count=markup.count('<picture><source type="image/webp" srcset="'+logo+'"><img src="'+png+'"')
    assert count>0 and count==markup.count('<img src="'+png+'"')
    fallbacks+=count
assert fallbacks==10
print('Route, preload, deferred scene, dynamic fragments and 10 PNG fallback checks passed')
if opts.visual:
    from PIL import Image,ImageChops,ImageStat
    a,b=(Image.open(root/src[1:]).convert('RGBA') for src in (png,logo))
    assert a.size==(2048,2048) and b.size==(384,384)
    a=a.resize(b.size,Image.Resampling.LANCZOS)
    for colour in ['#141414','#ffeed7']:
        bg=Image.new('RGBA',b.size,colour)
        pics=[Image.alpha_composite(bg,im).convert('RGB') for im in (a,b)]
        differences=ImageStat.Stat(ImageChops.difference(*pics)).mean
        print('Mean absolute RGB error out of 255',colour,*[round(v,3) for v in differences])
        assert max(differences)<2
    boxes=[im.getchannel('A').point(lambda x:255 if x>50 else 0).getbbox() for im in (a,b)]
    assert all(abs(x-y)<=1 for x,y in zip(*boxes)),boxes
    print('Alpha bounds at 384px',boxes)
if opts.http:
    # Do not follow redirects. Only accept GETs for enumerated same-site URLs.
    urls={u for item in pages.values() for u in item['resources']+item['conditional']}
    urls.update([png,'/monolith/forge-scenes.json','/operations/snapshot.json'])
    class Handler(http.server.SimpleHTTPRequestHandler):
        protocol_version='HTTP/1.1'
        disable_nagle_algorithm=True
        def __init__(self,*args,**kwargs):super().__init__(*args,directory=root,**kwargs)
        def log_message(self,*args):pass
        def send_head(self):
            if self.path not in urls:
                self.send_error(404);return None
            return super().send_head()
    with http.server.HTTPServer(('127.0.0.1',0),Handler) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        conn=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=5)
        try:
            for u in sorted(urls):
                assert not urlsplit(u).netloc and u.startswith('/')
                f=(root/qa['path'](u)[1:]).resolve()
                assert root in f.parents
                conn.request('GET',u)
                response=conn.getresponse()
                assert response.status==200 and response.read()==f.read_bytes(),u
                allowed={'.mjs':{'application/javascript','text/javascript'},'.css':{'text/css'},
                         '.html':{'text/html'},'.json':{'application/json'},'.webp':{'image/webp'}}
                if f.suffix in allowed:assert response.headers.get_content_type() in allowed[f.suffix],u
        finally:
            conn.close();server.shutdown();thread.join()
    print('Loopback static GETs verified',len(urls))
