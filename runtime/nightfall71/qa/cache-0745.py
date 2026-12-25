"""Generate independent module entry sets for two document generations."""
import json,sys,subprocess
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
class Entries(HTMLParser):
    def __init__(self,file):
        super().__init__()
        self.file=file
        self.roots=set()
        self.scope={}
        self.importmap=False
        self.ids=set()
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.add(a['id'])
        if tag=='script':
            self.importmap=a.get('type')=='importmap'
            if a.get('type')=='module':
                self.roots.add(urljoin(self.file,a['src']))
            for mod in a.get('data-admin-entry','').split(','):
                if mod.strip():self.roots.add(urljoin(self.file,mod.strip()))
        if tag=='link' and a.get('rel')=='modulepreload':
            self.roots.add(urljoin(self.file,a['href']))
    def handle_endtag(self,tag):
        if tag=='script':self.importmap=False
    def handle_data(self,text):
        if self.importmap:
            for prefix,table in json.loads(text)['scopes'].items():
                self.scope[urljoin(self.file,prefix)]={urljoin(self.file,k):urljoin(self.file,v) for k,v in table.items()}
def pages(root):
    rows=[]
    for path in sorted(root.rglob('*.html')):
        p=Entries('/'+path.relative_to(root).as_posix())
        p.feed(path.read_text());p.close()
        rows.append(dict(page=p.file,roots=sorted(p.roots),scope=p.scope,ids=sorted(p.ids)))
    assert len(rows)==127
    return rows
if __name__=='__main__':
    w=Path(sys.argv[1])
    docs=[pages(w/n) for n in ['base','site']]
    assert [d['page'] for d in docs[0]]==[d['page'] for d in docs[1]]
    subprocess.run(['node','--no-warnings','--experimental-vm-modules',str(Path(__file__).with_suffix('.mjs')),str(w)],
                   input=json.dumps(docs),text=True,check=True)
