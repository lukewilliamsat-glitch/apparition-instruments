"""Mutation checks for the offline route audit. Never edit the staged site."""
import runpy, tempfile, unittest
from pathlib import Path

audit=runpy.run_path(str(Path(__file__).with_name('routes-0045.py')))['audit']

class Checks(unittest.TestCase):
    def setUp(self):
        d=tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.root=Path(d.name)
        self.write('index.html','''<link rel="stylesheet" href="theme.css">
        <picture><source type="image/webp" srcset="/logo.webp"><img src="logo.png"></picture>
        <a href="/old/">Old</a><a href="/detail/#exists">Jump</a>
        <a href="https://example.invalid/">Offsite</a>
        <script type="module" src="./app.mjs" data-admin-entry="/protected.mjs"></script>
        <link rel="modulepreload" href="./eager.mjs?v=1">''')
        self.write('_redirects','/old/ /detail/ 301')
        self.write('sitemap.xml','<urlset><url><loc>https://apparitioninstruments.co.uk/detail/</loc></url></urlset>')
        self.write('detail/index.html','<div id="exists"></div>')
        self.write('logo.png','fallback');self.write('logo.webp','webp')
        self.write('theme.css','''@import "./base.css";@supports (mask-image:url(probe.svg)){
          .a{background:url("data:image/svg+xml,%3Cfilter id='sprite'%3Eurl(%23x)%3C/filter%3E")}
          .b{mask:url(#foo)}
        }''')
        self.write('base.css','/*url(nonexistent)*/.example{background:url(/logo.webp)}')
        self.write('app.mjs','''import {a} from "./eager.mjs?v=1"; import("./later.mjs");
        throw Error("This audit must only link");''')
        self.write('eager.mjs','export const a=1;')
        self.write('later.mjs','export const b=2;')
        self.write('protected.mjs','export const c=3;')
    def write(self,k,v):
        f=self.root/k;f.parent.mkdir(parents=True,exist_ok=True);f.write_text(v)
    def test_distinct_fetch_classes(self):
        report=audit(self.root);self.assertEqual(report['errors'],[]);self.assertEqual(report['fragments'],[])
        row=report['pages']['/index.html']
        self.assertEqual(row['resources'],sorted(['/index.html','/app.mjs','/eager.mjs?v=1','/logo.webp','/theme.css','/base.css']))
        self.assertEqual(row['conditional'],['/later.mjs','/protected.mjs'])
        self.assertEqual(row['unused'],[])
    def test_missed_hint_query_and_missing_resources(self):
        self.write('app.mjs','import "./eager.mjs?v=2"; import("./missing.mjs");')
        self.write('base.css','@import url("bad.css");.a{background:url("absent.svg")}')
        (self.root/'logo.png').unlink()
        self.write('detail/index.html','<a href="/not-a-route/">Missing</a>')
        r=audit(self.root)
        self.assertEqual(r['pages']['/index.html']['unused'],['/eager.mjs?v=1'])
        for v in ['missing.mjs','bad.css','absent.svg','logo.png','not-a-route']:
            self.assertTrue(any(v in e for e in r['errors']),v)
        self.assertEqual(r['fragments'],[('/index.html','/detail/index.html','exists')])
    def test_invalid_binding_without_execution(self):
        self.write('eager.mjs','export const wrong=0;')
        self.assertTrue(any('export' in e for e in audit(self.root)['errors']))
    def test_scoped_import_map(self):
        self.write('index.html','''<script type="importmap">{"scopes":{"/detail/":{"/eager.mjs":"./protected.mjs"}}}</script>
              <script type="module" src="/detail/boot.mjs"></script>''')
        self.write('detail/boot.mjs','import {c} from "../eager.mjs";')
        r=audit(self.root);self.assertEqual(r['errors'],[])
        self.assertEqual(r['pages']['/index.html']['eager'],['/detail/boot.mjs','/protected.mjs'])

if __name__=='__main__':unittest.main()
