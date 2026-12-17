"""Apply only presentation changes to the verified ETERNITY distribution."""
from pathlib import Path
import shutil, re, subprocess
here=Path(__file__).parent
root=Path("static")
assert not (root/'visual').exists()
shutil.copytree(here/'files',root,dirs_exist_ok=True)
def read(path):
    return (root/path).read_text()
def write(path,data):
    (root/path).write_text(data)
def once(source,old,new):
    assert source.count(old)==1, old
    return source.replace(old,new)
def style(source,name):
    return once(source,'</head>',f'<link rel="stylesheet" href="/visual/{name}.css?v=vc1"></head>')
def splice(source,start,end,body):
    a=source.index(start)
    return source[:a]+body+source[source.index(end,a):]
def content(name):
    return (here/name).read_text()

landing=read('wiring-kits/index.html')
old=landing[landing.index('<div class="family-browser"'):landing.index('<details class="fitment-panel"')]
landing=splice(landing,'<main','<details class="fitment-panel"',content('harness.html').replace('@@families@@',old))
landing=once(landing,'</main>','</div></section><section class="vc-end"><h2>Ready to choose?</h2><a class="vc-btn" href="#collection">Find your platform ↑</a></section></main>')
write('wiring-kits/index.html',style(landing,'collection').replace('landing.mjs?v=p10f','landing.mjs?v=vc1'))
js=read('wiring-kits/landing.mjs')
js=splice(js,'const stylesheet=', 'try{', '''const fit=document.getElementById("fitment");
function openGuide(){if(location.hash==="#fitment")fit.open=true}
openGuide();
window.addEventListener("hashchange",openGuide);
const hero=document.querySelector(".vc-hero"), art=hero.querySelector(".vc-art");
const reduced=matchMedia("(prefers-reduced-motion: reduce), (max-width: 760px)");
let pending=false;
function move(){
 if(pending)return;
 pending=true;
 requestAnimationFrame(()=>{
  pending=false;
  const y=-hero.getBoundingClientRect().top;
  art.style.transform=reduced.matches?"none":"translateY("+Math.min(42,Math.max(0,y*.085))+"px)";
 });
}
window.addEventListener("scroll",move,{passive:true});
reduced.addEventListener("change",move);move();
''')
js=once(js,' for(const family of visible){',''' const flagship=visible.find(x=>x.family==='les-paul');
 if(flagship){
  const panel=document.querySelector('.vc-flagship'),link=panel.querySelector('a');
  panel.hidden=false;
  panel.querySelector('h3').textContent=flagship.title;
  if(flagship.builderEnabled){link.href=deploymentPath(flagship.route);link.hidden=false;}
  else panel.querySelector('small').textContent='Builder unavailable';
 }
 for(const family of visible){''')
write('wiring-kits/landing.mjs',js)
tools=read('interactive-tools/index.html')
main=tools.split('<main')[1].split('</main>')[0]
routes=re.findall(r'<a class="it-link" href="([^"]+)"',main)
assert [x.split('?')[0] for x in routes]==['/circuit-forge/','/circuit-forge/','/wiring-generator/','/circuit-forge/','/treble-bleed-designer/','/les-paul-kits/','/luthier-hub/']
assert 'mode=signal' in routes[3] and 'mode=physical' in routes[1]
svgs=re.findall(r'<svg .*?</svg>',main,re.S)
new=content('workshop.html').replace('@@signal@@',svgs[0]).replace('@@curve@@',svgs[-1])
for i,url in enumerate(routes):
    new=new.replace(f'@@{i}@@',url)
assert '@@' not in new
write('interactive-tools/index.html',style(splice(tools,'<main','</main>',new),'collection'))

studio=style(read('les-paul-kits/index.html'),'studio')
studio=splice(studio,'<div class="kit-intro"', '<p class="guided-notice"', '''<div class="kit-intro"><a class="text-link" href="/wiring-kits/">← The Harness Collection</a>
<p class="eyebrow">The Configuration Studio &nbsp; / &nbsp; LP · 04</p>
<h1>Build your Les Paul harness.</h1>
<p>Two volumes. Two tones. Hand assembled and electrically tested in the UK.</p></div>''')
action=re.search('<div class="kit-action-row">.*?</div>',studio).group()
studio=once(studio,action,'')
studio=once(studio,'</a></div><div class="kit-layout">','</a>'+action+'</div><div class="kit-layout">')
studio=once(studio,'Your kit <strong id="builder-total">','Review total <strong id="builder-total">')
studio=once(studio,'<div class="kit-summary"','<div class="kit-summary"')
a=studio.index('<div class="kit-summary"')
b=studio.index('<div class="circuit-card"',a)
c=studio.index('</aside>',b)
studio=studio[:a]+studio[b:c]+studio[a:b]+studio[c:]
studio=once(studio,'<div class="form-heading">','<div class="form-heading">')
write('les-paul-kits/index.html',studio)
forge=style(read('circuit-forge/index.html'),'workbench')
write('circuit-forge/index.html',forge)
shell=read('circuit-forge/application-shell.mjs')
shell=once(shell,"'Assembly view'","'Build'").replace("title:'Circuit',node:physical","title:'Circuit Lab',node:physical").replace("title:'Signal',node:signal","title:'Signal Lab',node:signal").replace("title:'Local Save / Share'","title:'Save / Share'").replace("panelLabels:{properties:","panelLabels:{browser:'Configure',properties:")
shell=once(shell," shell.browser.classList.add",''' shell.appbar.querySelector('strong').textContent='SIGNAL FORGE';
 // Keep the original links and their availability guards in the same document.
 shell.node.querySelector('.forge-shell-workspacebar').after(buildActions);
 const workshop=make('a','Signal Workshop');
 workshop.href=deploymentPath('/interactive-tools/');
 buildActions.prepend(workshop);
 shell.browser.classList.add''')
write('circuit-forge/application-shell.mjs',shell)
# Decorative layers are inserted inside existing hardware, before labels and hit regions.
artpath='electronics/presentation/component-artwork.mjs'
art=read(artpath)
def paint(target,detail):
    global art
    art=once(art,target,target+'<g data-finish="vc" aria-hidden="true" pointer-events="none">'+detail+'</g>')
paint('<circle class="metal" cy="82" r="54"/>','''<circle cy="82" r="52" fill="#a6a594" stroke="#ede7ce" stroke-width="2"/>
<circle cy="82" r="47" fill="#b9b9a9" stroke="#64665e" stroke-width="2"/>
<path d="M-45 76A46 46 0 0 1 41 62L0 82Z" fill="#fff8d9" opacity=".38"/>
<path d="M-38 108L0 82L45 92A46 46 0 0 1 -38 108" fill="#555950" opacity=".16"/>
<circle cy="82" r="38" stroke="#808173" stroke-width="1" fill="none"/>
<circle cy="82" r="35" stroke="#eae7cf" fill="none"/>
<circle cy="82" r="17" stroke="#e6dfc4" stroke-width="2" fill="#74756b"/>
<circle cy="82" r="13" stroke="#52554e" fill="#878a7e"/>
<path d="M-50 73A51 51 0 0 1 28 39M-32 67A35 35 0 0 1 12 49M-14 78A15 15 0 0 1 11 72" stroke="#fffbe7" fill="none" stroke-width="2"/>''')
paint('<path class="board" d="M-52 116h104v23H-52z"/>','''<rect x="-51" y="117" width="102" height="21" rx="3" fill="#8d4f2c" stroke="#562f20"/><path d="M-47 119H47" stroke="#dfa975" fill="none" stroke-width="2"/><path d="M-49 136H49" stroke="#58311e" stroke-width="3"/><circle cx="-21" cy="127" r="3" fill="#dfb975"/><circle cx="21" cy="127" r="3" fill="#dfb975"/>''')
paint('<path class="metal pot-solder-lug" data-lug-x="${x}" d="M${x-6} 126h12v23h-12z"/>','''<path d="M${x-4} 146v-18h9" fill="none" stroke="#fff4cc" stroke-width="2"/><path d="M${x+4} 129v18" stroke="#8e805f"/>''')
paint('<path class="board" d="M-33 218h66v70h-66z"/>','''<rect x="-32" y="219" width="64" height="68" rx="3" fill="#8e5030" stroke="#5c341e" stroke-width="2"/><path fill="none" stroke="#d89f67" stroke-width="2" d="M-29 285V222H29M0 222V284"/><path d="M-35 215h70" stroke="#f5e9c7" stroke-width="2"/>''')
paint('<circle class="screw" cx="${16+i*25}" cy="${y}" r="6"/>','''<circle cx="${16+i*25}" cy="${y}" r="4.7" stroke="#f7efda" fill="#b3b4aa"/><path d="M${12+i*25} ${y-1}q4-7 8 0" fill="none" stroke="#fffbea" stroke-width="1.5"/>''')
for cls,x,y,w,h,r,colour,high in [('bobbin-dark',0,10,156,49,9,'#262723','#676960'),('bobbin-light',0,68,156,49,9,'#dabd87','#ffe7b5'),('bobbin-light',0,27,156,58,26,'#e6ce9e','#fff2cd'),('bobbin-dark',0,10,156,100,9,'#252622','#777871')]:
    paint(f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>',f'<rect x="2" y="{y+2}" width="{w-4}" height="{h-4}" rx="{r-1}" fill="{colour}" stroke="{high}" stroke-width="1.5"/><path d="M{r} {y+5}H{w-r}" stroke="{high}" stroke-width="2"/><path d="M{r} {y+h-4}H{w-r}" stroke="#111" stroke-opacity=".4" stroke-width="3"/>')
paint('<path class="rim" d="M-19-10h38M-19 10h38"/>','''${style==='disc'?'<circle r="18" fill="#bf752f" stroke="#edac51"/><path d="M-14 0A14 14 0 0 1 7-12" stroke="#ffd68d" stroke-width="2" fill="none"/>':'<rect x="-27" y="-14" width="54" height="28" rx="'+(style==='film'?2:8)+'" fill="'+(style==='film'?'#874126':'#c15a20')+'"/><path d="M-23-7Q-22-12-16-12H17Q22-12 23-7" stroke="#ffb961" stroke-width="2" fill="none"/><path d="M-22 8Q-20 12-15 12H17Q22 12 23 8" stroke="#87390f" stroke-width="3" fill="none"/>'}
${c.value?'<text data-vc-mark="value" x="0" y="3" text-anchor="middle" fill="#ffefd2" stroke="none" style="font:bold 8px monospace;fill:#ffefd2;stroke:none">'+esc(String(c.value).length<=8?c.value:'')+'</text>':''}''')
paint('<path class="resistor-body" d="M-28-7l6-5h44l6 5V7l-6 5h-44l-6-5z"/>','''<path d="M-26-6L-22-10H22L26-6" stroke="#fff4d7" stroke-width="2" fill="none"/><path d="M-26 6L-22 10H22L26 6" stroke="#8a714a" stroke-width="3" fill="none"/>''')
paint('<path class="switch-wafer" d="M-66 32h132v47H-66z"/>','''<rect x="-64" y="34" width="128" height="43" rx="3" fill="#96633a" stroke="#674226"/><path d="M-61 36H61M-61 73H61" fill="none" stroke="#dfb374" stroke-width="2"/>''')
paint('<rect class="switch-wafer" x="-34" y="-8" width="68" height="73" rx="3"/>','''<rect x="-32" y="-6" width="64" height="69" rx="2" fill="#875439" stroke="#e0b47b" stroke-width="2"/>''')
paint('<path class="blade-wafer" d="M-6 ${wafer}h162v9H-6z"/>','''<rect x="-5" y="${wafer+1}" width="160" height="7" fill="#996440"/><path d="M-4 ${wafer+2}H155" stroke="#f2c592" fill="none"/>''')
paint('<circle class="metal" cy="48" r="24"/>','''<circle cy="48" r="22" fill="#ccac71" stroke="#ebdbac" stroke-width="2"/><circle cy="48" r="16" stroke="#785e38" stroke-width="2" fill="#e1c38a"/><path d="M-18 43A19 19 0 0 1 13 34" fill="none" stroke="#fff2c5" stroke-width="2"/>''')
paint('<path class="ground-symbol" d="M0 0v12m-16 0h32m-25 7h18m-13 7h8"/>','''<path d="M-16 12H16M-9 19H9M-4 26H4" fill="none" stroke="#717664" stroke-linecap="round" stroke-width="3"/>''')
# Keep generated JS strings on one line within each literal.
art=re.sub(r'<g data-finish="vc".*?</g>',lambda m:m[0].replace('\n',''),art,flags=re.S)
write(artpath,art)
subprocess.run(['node',str(here/'assembly.mjs')],check=True)
page=style(read('admin/orders/index.html'),'orders')
page=once(page,'<h2 id="detail-title"></h2>','<div id="vc-order-bar"><h2 id="detail-title"></h2></div>')
write('admin/orders/index.html',once(page,'./app.mjs?build=nexus-autonomy','./app.mjs?build=vc1'))
app=read('admin/orders/app.mjs')
app=once(app,'function render(){','function render(){\n resetOrderWorkspace();')
app=once(app,'  return;}\n if(aftercareView)', '  mountOrderWorkspace(order);\n  return;}\n if(aftercareView)')
write('admin/orders/app.mjs',"import {resetOrderWorkspace,mountOrderWorkspace} from '/visual/orders.mjs?v=vc1';\n"+app)
profit=read('admin/orders/profitability.mjs')
profit=once(profit,' panel.append(title.header,cards,columns,packing,review,reconcile,inputsHost,status);',""" const evidence=element(d,'details',null,'vc-evidence');
 evidence.append(element(d,'summary','Acquisition and advertising evidence'),reconcile);
 panel.append(title.header,columns,review,cards,evidence,packing,inputsHost,status);""")
write('admin/orders/profitability.mjs',profit)
