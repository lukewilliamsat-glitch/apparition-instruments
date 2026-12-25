"""Graph, scope and reversal checks for the private URL-only cache revision."""
from pathlib import Path
import json, re, runpy, sys, unittest
from collections import Counter
from urllib.parse import urljoin, urlsplit
from html import unescape
from cache_patch import digest, manifest, index, recipe, edit, REVIEW, FINAL

BASE = 'cdb5754ab56aec22bfec83253aedd005e75239fbdf577446b61d6f953c32b70c'
QA = {'routes-0045.py':'b355efee05a527303760f664369af34719eab7eac3865241263ede01b4d8cdc3',
      'modules-0045.mjs':'adb2f24a3b46cf8654e32fe18501434422146566eca77fc4d0f98d17abec80c9'}
keys = ('eager','conditional','preloads','css','dispatch','entries','admin')
def urls(report):
    return {v for row in report['pages'].values() for key in keys for v in row[key]}
def stale(older, current, original, final):
    return {url for url in urls(older) & urls(current)
            if original[urlsplit(url).path[1:]] != final[urlsplit(url).path[1:]]}
def untag(url):
    return re.sub(r'[?&]nf=71c1$', '', url)

class Cache(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for name, h in QA.items():
            path = work/'qa'/name
            if digest(path.read_bytes()) != h:
                raise ValueError('Unrecognised audit helper')
        cls.trees = list(map(index, [work/'base', work/'site', updated]))
        if list(map(manifest, cls.trees)) != [BASE, REVIEW, FINAL]:
            raise ValueError('Input or output does not match the release')
        audit = runpy.run_path(str(work/'qa/routes-0045.py'))['audit']
        cls.old, cls.review, cls.final = map(audit, [work/'base', work/'site', updated])
        cls.ops = recipe()

    def test_01_reproduce_prior_exposure(self):
        v = stale(self.old, self.review, *self.trees[:2])
        paths = {urlsplit(u).path for u in v}
        self.assertEqual(Counter(Path(p).suffix for p in paths), {'.mjs':15,'.css':2})
        self.assertIn('/site.mjs',v)
        self.assertIn('/visual/velocity/catalogue-67/detail.mjs',v)

    def test_02_zero_stale_asset_urls(self):
        for i, report in enumerate([self.old,self.review]):
            self.assertEqual(stale(report,self.final,self.trees[i],self.trees[2]), set())
        known = {u for v in self.ops.values() for _,u in v['insert']}
        self.assertEqual({untag(u) for u in urls(self.final) if u != untag(u)}, known)
        self.assertEqual(len(known),64)
        self.assertEqual(len({urlsplit(u).path for u in urls(self.final)}),
                         len({urlsplit(u).path for u in urls(self.review)}))

    def test_03_same_graph_and_request_counts(self):
        pages = self.final['pages']
        self.assertEqual(pages.keys(), self.review['pages'].keys())
        self.assertEqual(len(pages),127)
        self.assertEqual(self.final['errors'],[])
        self.assertEqual(self.final['summary']['unused_hints'],0)
        self.assertEqual(self.final['summary']['dispatch'],20)
        for name, row in pages.items():
            prev = self.review['pages'][name]
            for key in (*keys,'repeated','resources','images'):
                self.assertEqual(sorted(untag(u) for u in row[key]),sorted(prev[key]),(name,key))
            self.assertEqual(row['requests'],prev['requests'],name)

    def test_04_entry_and_preload_identity(self):
        menu = product = listing = 0
        for name, row in self.final['pages'].items():
            for v in row['entries']:
                path = urlsplit(v).path
                if path == '/site.mjs':
                    menu += 1
                    self.assertNotEqual(v,untag(v),name)
                if path in ('/storefront/collection-67.mjs','/storefront/entry.mjs'):
                    self.assertNotEqual(v,untag(v),name)
            if name.startswith(('/products/','/components/')):
                [target] = row['dispatch']
                self.assertEqual(row['preloads'].count(target),1,name)
                self.assertNotEqual(untag(target),target,name)
                if name.startswith('/products/'):
                    product += 1
                    self.assertTrue(target.endswith('/detail.mjs?nf=71c1'))
                else:
                    listing += 1
                    self.assertTrue(target.endswith('/listing.mjs?nf=71c1'))
        self.assertEqual((menu,product,listing),(95,14,4))

    def test_05_byte_scope_and_undo(self):
        before, after = self.trees[1:]
        self.assertEqual({k for k in before if before[k]!=after[k]},self.ops.keys())
        self.assertEqual(Counter(Path(k).suffix for k in self.ops),{'.html':122,'.mjs':40})
        self.assertEqual(sum(len(v['insert']) for v in self.ops.values()),279)
        for k,row in self.ops.items():
            source = (work/'site'/k).read_bytes()
            result = (updated/k).read_bytes()
            self.assertEqual(re.sub(rb'(?:\?|&amp;|&)nf=71c1', b'', result),source,k)
            self.assertEqual(edit(k,result,row,True),source,k)
            for offset, recorded in row['insert']:
                left = source[max(0,offset-256):offset].decode('utf8',errors='ignore')
                if k.endswith('.mjs'):
                    m = re.search(r"""(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)$""",left)
                else:
                    m = re.search(r"""(?:\b(?:href|src|data-admin-entry)=['"]|,)([^'",\s]+)$""",left)
                self.assertIsNotNone(m,(k,recorded))
                self.assertEqual(urljoin('/'+k,unescape(m[1])),recorded,(k,offset))

    def test_06_reject_drift_and_replay(self):
        for k in ['index.html','storefront/collection-67.mjs']:
            row = self.ops[k]
            good = (work/'site'/k).read_bytes()
            fixed = (updated/k).read_bytes()
            for bad in (good+b' ',fixed,good[:-1]):
                with self.assertRaises(ValueError):
                    edit(k,bad,row)
            with self.assertRaises(ValueError):
                edit(k,good,row,True)

if __name__ == '__main__':
    if len(sys.argv)!=3 or not __debug__:
        sys.exit('Usage: python3 test_cache.py REVIEW_WORK REVISED_SITE')
    work,updated=map(Path,sys.argv[1:])
    unittest.main(argv=sys.argv[:1],verbosity=2)
