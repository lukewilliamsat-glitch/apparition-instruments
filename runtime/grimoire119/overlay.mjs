import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const write=async(path,text)=>{await mkdir(resolve(root,path,'..'),{recursive:true});await writeFile(resolve(root,path),text);};
const base=await readFile(resolve(root,'luthier-hub/index.html'),'utf8');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const page=(title,description,main,path)=>base.replace(/<title>.*?<\/title>/,'<title>'+title+' | Apparition Instruments</title>')
 .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+escape(description)+'">')
 .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g,'')
 .replaceAll('https://apparitioninstruments.co.uk/luthier-hub/','https://apparitioninstruments.co.uk'+path)
 .replace(/<main[\s\S]*?<\/main>/,'<main id="main" class="hub-v4"><div class="hub-wrap">'+main+'</div></main>')
 .replace('</head>','<link rel="stylesheet" href="/grimoire/grimoire.css"></head>')
 .replaceAll('>Luthier Hub<','>Grimoire<').replaceAll('href="/luthier-hub/"','href="/grimoire/"');
const categories=['Getting started','Potentiometers','Capacitors','Treble bleeds','Wiring configurations','Pickups and switching','Installation','Testing and troubleshooting'];
const routes=[
 ['Getting started','potentiometers-explained','Guitar potentiometers explained'],
 ['Getting started','reading-a-circuit-model','Reading a circuit model'],
 ['Potentiometers','250k-vs-500k-pots','250K and 500K controls'],
 ['Potentiometers','audio-vs-linear-taper-pots','Audio and linear taper'],
 ['Potentiometers','guitar-pot-lug-numbering-wiring','Potentiometer terminal reference'],
 ['Capacitors','022-vs-047-tone-capacitors','Choosing a tone capacitor'],
 ['Capacitors','how-a-guitar-tone-control-works','How the tone control works'],
 ['Treble bleeds','treble-bleeds','Treble bleed networks'],
 ['Wiring configurations','modern-vs-50s-les-paul-wiring','Modern and 50s Les Paul wiring'],
 ['Wiring configurations','independent-dependent-volumes','Independent and dependent volumes'],
 ['Pickups and switching','pickup-conductors','Pickup conductor identification'],
 ['Pickups and switching','push-pull-dpdt','Push/pull DPDT switching'],
 ['Installation','les-paul-installation','Installing a Les Paul wiring kit'],
 ['Testing and troubleshooting','troubleshooting','Diagnosing a passive guitar'],
 ['Testing and troubleshooting','guitar-grounding-common-problems','Grounding and shielding'],
 ['Testing and troubleshooting','output-jack-faults','Output jack faults']
];
for(const [,path] of routes)await readFile(resolve(root,'luthier-hub',path,'index.html'));
const cards=routes.map(([category,path,title])=>'<article class="hub-card" data-category="'+category+'" data-search="'+escape(category+' '+title)+'"><p>'+category+'</p><h2><a href="/luthier-hub/'+path+'/">'+title+'</a></h2></article>').join('');
await write('grimoire/index.html',page('GRIMOIRE — Guitar electronics knowledge','Technical guides, wiring references and installation guidance for Apparition guitar electronics.',
 '<header><p class="hub-kicker">APPARITION / GRIMOIRE</p><h1>Understand your guitar.<br><em>Build with confidence.</em></h1><p>Choose a technical guide, identify a component or follow your supported wiring configuration.</p></header><nav class="guide-actions" aria-label="Knowledge tools"><a href="/initiation/">Installation guidance</a><a href="/wiring-generator/">Wiring diagram library</a><a href="/circuit-forge/">Signal Forge</a><a href="/specimen-vault/">Inspect components</a></nav><section aria-label="Guide library"><label>Search guides<input id="guide-search" type="search"></label><label>Category<select id="guide-category" aria-label="Category"><option value="">All categories</option>'+categories.map(c=>'<option>'+c+'</option>').join('')+'</select></label><p id="guide-count" role="status"></p><div class="guide-grid">'+cards+'</div><p id="guide-empty" hidden>No guides match. Try a different search or category.</p></section><p><a href="/luthier-hub/">Browse the full technical reference</a></p><script type="module" src="/grimoire/library.mjs"></script>','/grimoire/'));
await write('grimoire/library.mjs',await readFile(new URL('library.mjs',import.meta.url),'utf8'));
await write('grimoire/grimoire.css',' .hub-wrap{padding-block:3rem;max-width:1200px;margin:auto;padding-inline:clamp(18px,4vw,50px)}.hub-wrap h1{font-size:clamp(36px,7vw,80px)}.guide-actions{display:flex;gap:1.5rem;flex-wrap:wrap;margin:2rem 0}.guide-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:1rem}.guide-grid article{padding:1.5rem;border:1px solid #50483c}.guide-grid [hidden]{display:none}.hub-wrap label{display:block;margin:1rem 0}.hub-wrap input,.hub-wrap select{font:inherit;padding:.7rem;background:#181818;color:#eee;border:1px solid #8a795d;max-width:100%}.guide-frame{width:100%;height:75vh;border:1px solid #50483c}.guide-qr canvas{background:white;padding:16px;max-width:100%}@media print{header.site-header,.guide-actions,footer,button{display:none}.guide-frame{height:900px}}');
await write('initiation/index.html',page('INITIATION — Installation reference','Open and share the installation reference for your supported wiring configuration.',
 '<p class="hub-kicker">APPARITION / INITIATION</p><h1>Your installation reference.</h1><p id="installation-summary" role="status">Reading the supported configuration…</p><nav class="guide-actions"><a id="installation-article">Read installation guide</a><a id="installation-diagram">Open diagram and step-by-step build</a><a href="/grimoire/">Technical reference</a></nav><p>Confirm the physical components, pickup conductor functions and terminal orientation against your instrument before following the reference.</p><button id="installation-qr" type="button" disabled>Show installation QR code</button><button id="installation-print" type="button" disabled>Print this reference</button><div class="guide-qr" id="installation-code" aria-live="polite"></div><p id="installation-link"></p><script type="module" src="/initiation/app.mjs"></script>','/initiation/'));
await write('initiation/app.mjs',await readFile(new URL('initiation.mjs',import.meta.url),'utf8'));
await mkdir(resolve(root,'initiation'),{recursive:true});
await copyFile(new URL('qr.mjs',import.meta.url),resolve(root,'initiation/qr.mjs'));
let redirects=await readFile(resolve(root,'_redirects'),'utf8');
redirects+='\n/admin/scribe /admin/hub-cms/ 302\n/admin/scribe/ /admin/hub-cms/ 302\n';
await writeFile(resolve(root,'_redirects'),redirects);
const kitFile=resolve(root,'les-paul-kits/kits.mjs');
let kit=await readFile(kitFile,'utf8');
kit=kit.replace("destination=url(drawing,state);","destination=url(drawing,state);if(selector==='#kit-installation-guide')destination=destination.replace('/luthier-hub/les-paul-installation/','/initiation/');");
await writeFile(kitFile,kit);
const hub=resolve(root,'luthier-hub/index.html');
await writeFile(hub,(await readFile(hub,'utf8')).replace('<main id="main" class="hub-v4">','<main id="main" class="hub-v4"><nav class="hub-wrap" aria-label="Grimoire"><a href="/grimoire/">Browse GRIMOIRE guides by topic</a> · <a href="/initiation/">Open an installation reference</a></nav>'));
const map=resolve(root,'sitemap.xml');
await writeFile(map,(await readFile(map,'utf8')).replace('</urlset>','<url><loc>https://apparitioninstruments.co.uk/grimoire/</loc></url><url><loc>https://apparitioninstruments.co.uk/initiation/</loc></url></urlset>'));
const editor=resolve(root,'admin/hub-cms/index.html');
await writeFile(editor,(await readFile(editor,'utf8')).replace('Luthier Hub Articles','SCRIBE — Technical guides').replace('<h1>Luthier Hub Articles</h1>','<h1>SCRIBE — Technical guides</h1>'));
