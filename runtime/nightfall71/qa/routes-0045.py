"""Offline inventory of release 70 and later NIGHTFALL checkpoints. Python 3 + Node 24.
Examples: python3 routes-0045.py WORK/site [--details] [--strict] [--json]
Eager = HTML + stylesheets including imports + eager img (1x, widest w) + preloads
+ external module scripts and static imports + the one detected storefront dispatch.
A URL counts once per document with its query intact. Raw file sizes, cold loads.
Optional graphs are checked, not charged. Excludes CSS background/font choices
unless preloaded, rendered JS assets, network calls and any speculative descendants
of unused modulepreloads. Dynamic detection covers literal imports and data-admin-entry.
"""
import argparse, collections, json, re, subprocess, xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

ORIGIN='https://apparitioninstruments.co.uk'
DISPATCH={'/storefront/entry.mjs','/storefront/collection-67.mjs'}
SELECT=re.compile(r"""\[\s*['"](\w+)['"]\s*,\s*['"]([^'"]+)['"]\s*,\s*\(\)\s*=>\s*import\(['"]([^'"]+)['"]\)""")
DYNAMIC=re.compile(r"""\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)""")
META=re.compile(r"""new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)""")
MEDIA=re.compile(r"""['"](/[-a-zA-Z0-9._/]+\.(?:webp|glb|svg|png|json|woff2|jpg|mp4|wasm))(?:\?[^'"]*)?['"]""")
CSS_REF=re.compile(r"""(@import\s+)?url\(\s*['"]?([^"')\s]+)['"]?\s*\)|@import\s+['"]([^'"]+)['"]""",re.I)

def path(url):
    return unquote(url.split('?',1)[0])
def local(base,ref):
    u=urlsplit(urljoin(ORIGIN+base,ref))
    if u.scheme not in ('https','http') or u.hostname not in ('apparitioninstruments.co.uk','www.apparitioninstruments.co.uk'):return None
    return (u.path or '/')+('?' + u.query if u.query else '')
def styles(text):
    text=re.sub(r'/\*.*?\*/','',text,flags=re.S)
    # Do not treat a feature probe or a nested SVG filter in a data URI as a request.
    text=re.sub(r'@supports\b[^{]*\{','{',text,flags=re.I)
    text=re.sub(r"""url\(\s*(['"])data:.*?\1\s*\)""",'',text,flags=re.I|re.S)
    for m in CSS_REF.finditer(text):
        if (m[2] or m[3]).startswith('#'):continue
        yield ('style' if m[1] or m[3] else 'css-asset',m[2] or m[3])
def node(root,data):
    proc=subprocess.run(['node','--no-warnings','--experimental-vm-modules',str(Path(__file__).with_name('modules-0045.mjs')),str(root)],
                        input=json.dumps(data),capture_output=True,text=True,check=True)
    return json.loads(proc.stdout)

class Document(HTMLParser):
    def __init__(self,src):
        super().__init__()
        self.refs=[]; self.ids=set(); self.block=None; self.inline=[]; self.scopes={}; self.picture=None
        self.feed(src); self.close()
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids.add(a['id'])
        if a.get('style'):self.refs.extend(styles(a['style']))
        def add(k,v):
            if v:self.refs.append((k,v))
        if tag=='script':
            if a.get('src'):add('module' if a.get('type')=='module' else 'script',a['src'])
            else:self.block=a.get('type','classic')
            for v in a.get('data-admin-entry','').split(','):add('admin',v.strip())
        if tag=='style':self.block='style'
        if tag=='link':add({'stylesheet':'style','canonical':'route'}.get(a.get('rel'),a.get('rel','other')),a.get('href'))
        if tag in ('a','area','use'):add('route',a.get('href') or a.get('xlink:href'))
        if tag=='form':add('route',a.get('action'))
        if a.get('data-other'):add('optional',a['data-other'])
        if tag=='meta' and (a.get('property') or a.get('name')) in ('og:image','twitter:image'):
            add('metadata',a.get('content'))
        if tag=='meta' and a.get('http-equiv','').lower()=='refresh':add('route',re.split('url=',a['content'],flags=re.I)[-1])
        if tag=='picture':self.picture=''
        if tag in ('img','source','video','audio','iframe','input','image'):
            src=a.get('src') or a.get('href') or a.get('xlink:href')
            choices=[v.strip().split() for v in a.get('srcset','').split(',') if v.strip()]
            if choices:
                add('fallback',src)
                for v in choices:add('variant',v[0])
                src=next((v[0] for v in choices if len(v)==1 or v[1]=='1x'),choices[-1][0])
            if tag=='source' and self.picture=='' and not a.get('media') and a.get('type')=='image/webp':
                self.picture=src
            if tag=='img' and self.picture:
                add('fallback',src)
                src=self.picture
            add('img' if tag=='img' and a.get('loading')!='lazy' else 'optional',src)
            add('optional',a.get('poster'))
    def handle_data(self,data):
        if self.block=='style':self.refs.extend(styles(data))
        elif self.block=='importmap':self.scopes=json.loads(data)['scopes']
        elif self.block=='application/ld+json':json.loads(data)
        elif self.block=='classic':self.inline.append(data)
        elif self.block=='module':raise ValueError('Review new inline module')
    def handle_endtag(self,tag):
        if tag in ('style','script'):self.block=None
        if tag=='picture':self.picture=None

def audit(root):
    files={'/'+f.relative_to(root).as_posix():f for f in sorted(root.rglob('*')) if f.is_file()}
    sizes={k:f.stat().st_size for k,f in files.items()}
    docs={k:Document(f.read_text()) for k,f in files.items() if k.endswith('.html')}
    css={k:list(styles(f.read_text())) for k,f in files.items() if k.endswith('.css')}
    src={k:f.read_text() for k,f in files.items() if k.endswith('.mjs')}
    parsed=node(root,dict(files=[k for k in files if k.endswith(('.mjs','.js'))],inline=[(k,i) for k,d in docs.items() for i in d.inline]))
    imports=parsed['imports']
    dyn={k:DYNAMIC.findall(v) for k,v in src.items()}
    meta={k:META.findall(v) for k,v in src.items()}
    redirects={s.split()[0]:s.split()[1] for s in files['/_redirects'].read_text().splitlines() if s.strip().startswith('/')}
    errors=set(parsed['errors']); anchors=set(); checks=set(); reached=set(); pages={}
    def resolve(base,ref,kind):
        if ref.startswith(('data:','blob:','mailto:','tel:','javascript:')):return None
        url=local(base,ref)
        if not url:return None
        p=path(url)
        checks.add((base,kind,url))
        if kind=='route':
            p=redirects.get(p,p)
            if p not in files:p=p.rstrip('/')+'/index.html'
            fragment=unquote(urlsplit(ref).fragment)
            if fragment and p in docs and fragment not in docs[p].ids:anchors.add((base,p,fragment))
        if p not in files:
            errors.add(f'{kind} {base} -> {p}');return None
        return url
    sitemap=ET.parse(files['/sitemap.xml']).findall('.//{*}loc')
    for loc in sitemap:resolve('/sitemap.xml',loc.text,'route')
    for k,v in redirects.items():resolve(k,v,'route')
    groups=collections.defaultdict(set)
    for page,d in docs.items():
        scopes={s:{i:local(page,o) for i,o in m.items()} for s,m in d.scopes.items()}
        refs=collections.defaultdict(set)
        for kind,v in d.refs:
            u=resolve(page,v,kind)
            if u:refs[kind].add(u)
        style=set(); todo=list(refs['style'])
        while todo:
            u=todo.pop()
            if u in style:continue
            style.add(u)
            for kind,v in css.get(path(u),()):
                target=resolve(u,v,kind)
                if target and kind=='style':todo.append(target)
        selected=[]
        for entry in sorted(refs['module']):
            if path(entry) not in DISPATCH:continue
            matches=[(name,v) for name,key,v in SELECT.findall(src[path(entry)]) if key in d.ids]
            if len(matches)!=1:errors.add('dispatch '+page);continue
            u=resolve(entry,matches[0][1],'dispatch')
            if u:selected.append(u)
        def closure(seeds,conditional):
            seen=set(); todo=list(seeds)
            while todo:
                u=todo.pop()
                if u in seen:continue
                seen.add(u); p=path(u)
                if p not in imports:
                    errors.add('Missing module record '+u);continue
                for ref in meta[p]:
                    resolve(u,ref,'route' if ref.endswith(('/','.')) else 'URL')
                for spec in imports[p]+(dyn[p] if conditional and p not in DISPATCH else []):
                    v=resolve(u,spec,'import')
                    if not v:continue
                    for scope,table in scopes.items():
                        if u.startswith(scope):v=table.get(v,v)
                    todo.append(v)
            return seen
        eager=closure(refs['module']|set(selected),False)
        possible=closure(eager|refs['admin'],True)
        reached.update(map(path,possible))
        orphan=refs['modulepreload']-possible
        groups[json.dumps(scopes,sort_keys=True)].update(possible|refs['modulepreload'])
        total={page}|eager|style|refs['script']|refs['img']|refs['preload']|refs['modulepreload']
        def size(urls):return sum(sizes[path(u)] for u in urls)
        repeats=collections.Counter(map(path,eager))
        pages[page]=dict(dispatch=selected,entries=sorted(refs['module']),admin=sorted(refs['admin']),
            eager=sorted(eager),conditional=sorted(possible-eager),css=sorted(style),images=sorted(refs['img']),
            unused=sorted(orphan),unused_bytes=size(orphan),preloads=sorted(refs['modulepreload']),
            js=size(eager),styles=size(style),requests=len(total),bytes=size(total),resources=sorted(total),
            duplicate_js_bytes=size(eager)-sum(sizes[p] for p in repeats),
            repeated=sorted(u for u in eager if repeats[path(u)]>1))
    media=set(); disabled=set()
    for p in sorted(reached):
        for v in MEDIA.findall(src[p]):
            if v=='/assets/catalogue-images/manifest.json' and re.search(
                r"""enabled:\s*(?:false|!1),\s*manifestPath:['"]/assets/catalogue-images/manifest\.json['"]""",src[p]):
                disabled.add((p,v));continue
            media.add(v);resolve(p,v,'media literal')
    linked=node(root,dict(groups=[dict(entries=sorted(v),scopes=json.loads(k)) for k,v in groups.items()]))
    errors.update(linked['errors'])
    return dict(summary=dict(html=len(docs),sitemap=len(sitemap),syntax=parsed['checked'],modules=len(src),
        reachable_modules=len(reached),linked_urls_by_scope=linked['linked'],reference_checks=len(checks),
        dispatch=sum(bool(d['dispatch']) for d in pages.values()),unused_hints=sum(len(d['unused']) for d in pages.values()),
        media_literals=len(media),disabled_manifest_refs=len(disabled),
        missing_or_invalid=len(errors),fragment_review=len(anchors)),errors=sorted(errors),
        fragments=sorted(anchors),pages=pages)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('root',type=Path)
    for flag in ['details','strict','json']:cli.add_argument('--'+flag,action='store_true')
    args=cli.parse_args()
    report=audit(args.root)
    if args.json:print(json.dumps(report,indent=2))
    else:
        print(json.dumps(report['summary']))
        for e in report['errors']:print('ERROR',e)
        if args.details:
            for a in report['fragments']:print('Review fragment',*a)
            for k,r in report['pages'].items():
                print(k,r['bytes'],'bytes',r['requests'],'URLs',*r['dispatch'],'unused',*r['unused'])
    if report['errors'] or (args.strict and report['summary']['unused_hints']):raise SystemExit(1)
