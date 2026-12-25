"""Repeat the two cache regressions in a disposable WebKitGTK 4.1 browser."""
import ctypes as ct
import json
import mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from queue import Queue
from threading import Thread
import sys
import time
from urllib.parse import urlsplit

import gi
gi.require_version('Gtk', '3.0')
from gi.repository import Gtk
from cache_patch import REVIEW, FINAL, check, manifest, index

here = Path(__file__).resolve().parent
base_sha = 'cdb5754ab56aec22bfec83253aedd005e75239fbdf577446b61d6f953c32b70c'
script = (here/'probe.js').read_text().replace('// FIXTURE', (here/'fixture.js').read_text())
# Load the WebKitGTK C API directly to work without optional WebKit GI typelibs.
wk = ct.CDLL('libwebkit2gtk-4.1.so.0')
gtk = ct.CDLL('libgtk-3.so.0')
ptr, string, integer = ct.c_void_p, ct.c_char_p, ct.c_int

def bind(lib, name, result, *args):
    method = getattr(lib, name)
    method.restype = result
    method.argtypes = args
    return method

new = bind(wk,'webkit_web_view_new',ptr)
load = bind(wk,'webkit_web_view_load_uri',None,ptr,string)
manager = bind(wk,'webkit_web_view_get_user_content_manager',ptr,ptr)
install = bind(wk,'webkit_user_content_manager_add_script',None,ptr,ptr)
make_script = bind(wk,'webkit_user_script_new',ptr,string,integer,integer,ptr,ptr)
unref = bind(wk,'webkit_user_script_unref',None,ptr)
attach = bind(gtk,'gtk_container_add',None,ptr,ptr)

class Local(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, data, kind='text/plain', cache='no-store', status=200):
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Cache-Control', cache)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Content-Security-Policy',
            "default-src 'self' data: blob: 'unsafe-inline'; connect-src 'self'; "
            "base-uri 'self'; object-src 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        srv = self.server
        if self.path == '/__swap':
            srv.phase = 1
        elif self.path == '/__done':
            payload = self.rfile.read(min(int(self.headers['Content-Length']), 2048))
            srv.results.put(json.loads(payload))
        else:
            return self.reply(b'',status=403)
        self.reply(b'ok')

    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path
        if path == '/backend/public-config.mjs':
            return self.reply(b"export const publicBackendConfig={url:location.origin+'/mock',publishableKey:'fixture'}",
                              'application/javascript')
        srv = self.server
        phase = srv.phase
        root = srv.paths[phase]
        rel = path.lstrip('/') + ('index.html' if path.endswith('/') else '')
        item = (root / rel).resolve()
        if not item.is_relative_to(root) or not item.is_file():
            return self.reply(b'',status=404)
        cache = 'no-store'
        if item.suffix in ('.mjs','.css'):
            cache = 'public, max-age=300'
            srv.hits[phase].append(self.path)
        kind = {'.mjs':'application/javascript', '.html':'text/html; charset=utf-8'}.get(item.suffix)
        self.reply(item.read_bytes(),kind or mimetypes.guess_type(path)[0] or 'application/octet-stream',cache)

def run(base, candidate, path, width, expect):
    with ThreadingHTTPServer(('127.0.0.1',0), Local) as host:
        host.phase, host.paths = 0, (base,candidate)
        host.hits, host.results = [[],[]], Queue()
        Thread(target=host.serve_forever, args=(0.03,), daemon=True).start()
        window = Gtk.Window()
        window.set_decorated(False)
        window.set_default_size(width,844)
        view = new()
        attach(hash(window),view)
        js = make_script(script.encode(),1,0,None,None)
        install(manager(view),js)
        unref(js)
        window.show_all()
        load(view,('http://127.0.0.1:'+str(host.server_port)+path).encode())
        limit = time.monotonic()+20
        try:
            while host.results.empty() and time.monotonic()<limit:
                for _ in range(25):
                    if not Gtk.events_pending():
                        break
                    Gtk.main_iteration_do(False)
                time.sleep(.005)
            check(not host.results.empty(), 'Browser timeout')
            result = host.results.get()
            check(result == {'fixed':expect,'width':width}, str((path,width,result)))
            targets = (['/site.mjs'] if path=='/' else
                       ['/storefront/collection-67.mjs','/visual/velocity/catalogue-67/detail.mjs'])
            for asset in targets:
                check(asset in host.hits[0], 'Cold load missing '+asset)
                hits = [u for u in host.hits[1] if urlsplit(u).path==asset]
                check(hits == ([asset+'?nf=71c1'] if expect else []), str((asset,hits)))
            print(width,path,'fixed' if expect else 'original defect reproduced',flush=True)
        finally:
            window.destroy()
            host.shutdown()

if __name__ == '__main__':
    if len(sys.argv)!=3:
        sys.exit('Usage: python3 browser_check.py REVIEW_WORK REVISED_SITE')
    work, fixed = (Path(s).resolve() for s in sys.argv[1:])
    roots = [work/'base',work/'site',fixed]
    check([manifest(index(d)) for d in roots] == [base_sha,REVIEW,FINAL], 'Unexpected trees')
    for expect, tree in [(False,work/'site'),(True,fixed)]:
        for width in [320,390]:
            for path in ['/','/products/?id=cap-a']:
                run(roots[0],tree,path,width,expect)
