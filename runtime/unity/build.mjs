// Build on SPECTRE IX. Only these public HTML documents and the new presentation files may change.
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const source=fileURLToPath(new URL('.',import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const assets=['common.css','navigation.mjs','home.css','shop.css','shop.mjs','studio.css','studio.mjs'];
const path='visual/unity/'+hash(assets.map(f=>hash(read(source+f))).join('')).slice(0,16)+'/';
const files={};
function output(file,bytes){files[file]=hash(bytes);write('static/'+file,bytes)}
mkdirSync('static/'+path,{recursive:true});
for(const name of assets)output(path+name,read(source+name));
const pages={'index.html':'home','les-paul-kits/index.html':'studio'};
for(const name of ['','capacitors/','treble-bleeds/','potentiometers/'])pages['components/'+name+'index.html']='catalogue';
for(const name of ['','ai-pot-ss-alphamini-a500k/','ai-pots-bourns-a500k/','bleed-cap/','bleed-duncan/','bleed-premium/','bleed-prs/','cde-022/','cde-047/','cde-715p-600/','pot-long-alpha-b/','pot-short-alpha-a/','pot-short-cts-a/','sbe-600/'])pages['products/'+name+'index.html']='product';
const root='/visual/mastercraft/';
const guitar=root+'sv-017-1435cdc03c48e65d/lp.webp';
for(const file of [guitar,root+'pot.webp',root+'cap.webp',root+'bleed.webp'])assert(existsSync('static'+file));
const paths=html=>html.match(/<a\b[^>]*\bhref="([^"]+)"/g)?.map(a=>a.split('href="')[1].slice(0,-1));
function home(html){
 const cards=[
  ['Wiring kits','/wiring-kits/',guitar,'Choose 50s, 60s or Modern wiring, then specify the controls and capacitors for your Les Paul.','Explore wiring kits'],
  ['Components','/components/',root+'pot.webp','Compare pot tapers, shaft lengths and capacitor values for your next repair or upgrade.','Shop components'],
  ['Treble bleeds','/components/treble-bleeds/',root+'bleed.webp','Keep more of your top end as you roll back the volume. Compare capacitor-only and resistor circuits.','Explore treble bleeds']
 ];
 const shop='<div class="u-range">'+cards.map(([name,href,img,copy,cta],i)=>
  `<a href="${href}"><div class="u-mount"><img src="${img}" width="900" height="600" loading="lazy" alt="" decoding="async"><span aria-hidden="true">0${i+1}</span></div><div class="u-card"><h3>${name}</h3><p>${copy}</p><strong>${cta}<i aria-hidden="true"></i></strong></div></a>`).join('')+'</div>';
 html=html.replace(/<div class="product-list">[\s\S]*?(?=<div class="collection-foot">)/,shop)
  .replace('I / THE VOID','Nottingham, England')
  .replace(/<p class="intro">Beneath the surface.[\s\S]*?<\/p>/,`<p class="intro">Handwired guitar harnesses and individually tested components for your next build.</p>
   <div class="u-exits"><a href="/wiring-kits/">Explore wiring kits <i aria-hidden="true"></i></a><a href="/components/">Shop components</a></div>`)
  .replace('SCROLL TO AWAKEN','See the assembly')
  .replace('Skip to the shop ↓','Shop the range ↓')
  .replace('Carefully selected components. Meticulous craftsmanship. Nothing left to chance.','Explore the components in our Les Paul harness.')
  .replace('Independent spirit. Uncompromising detail.','Choose a complete harness or pick the parts yourself.')
  .replace('SMALL COMPONENTS. BIG INTENT.','APPARITION INSTRUMENTS')
  .replace(/<h2>Guitar electronics\.<br>\s*<em>Built with intent\.<\/em><\/h2>/,'<h2>From the <em>workshop.</em></h2>')
  .replace(/<p>From the turn of a volume knob[^<]*<\/p>/,'<p>Start with a complete rewire or change a single part. Each harness is assembled and tested by hand in the UK.</p>')
  .replace('From a single component to your next complete rewire.','Unsure where to start?')
  .replace('<a href="/wiring-kits/">Build your own specification ↗</a>','<a href="/wiring-kits/help-me-choose/">Help me choose a kit →</a>');
 assert(html.includes('u-exits')&&html.includes('u-range')&&!html.includes('product-list'));
 return html;
}
function studio(html){
 return html.replace('The Configuration Studio &nbsp; / &nbsp; LP · 04','Configuration Studio &nbsp; / &nbsp; Les Paul')
  .replace('Build your Les Paul harness.','Build your <em>Les Paul</em> harness.')
  .replace('Two volumes. Two tones. Hand assembled and electrically tested in the UK.','Two volumes, two tones. Handwired and electrically tested in the UK.')
  .replace(/<div class="mobile-kit-links">[\s\S]*?<\/div>/,`<nav class="u-locations" aria-label="Kit sections"><a href="#kit-options">Options</a><a href="#live-preview">Live circuit</a><a href="#kit-review">Review kit</a></nav>`)
  .replace('LES PAUL STYLE WIRING KIT','<span class="u-live" aria-hidden="true">Les Paul wiring kit</span>')
  .replace('Rear-view component diagram. Verify terminal functions on your actual hardware. Full Circuit shows the installation. Your Kit highlights supplied components. Verify the actual hardware terminals before soldering.','Rear view. Check the terminals on your actual hardware before soldering.')
  .replace('YOUR APPARITION','KIT REVIEW');
}
for(const [file,page] of Object.entries(pages)){
 const old=read('static/'+file,'utf8'),group=['catalogue','product'].includes(page)?'shop':page;
 assert(!old.includes('data-unity='));
 let html=old.replace('<body ',`<body data-unity="${page}" `).replace('</head>',`<link rel="stylesheet" href="/${path}common.css"><script type="module" src="/${path}navigation.mjs"></script><link rel="stylesheet" href="/${path}${group}.css">${page==='home'?'':'<script type="module" src="/'+path+group+'.mjs"></script>'}</head>`);
 if(page==='home')html=home(html);
 if(page==='studio')html=studio(html);
 assert(html.includes('data-unity=')&&html.includes(path));
 for(const url of new Set(paths(old)))if(page!=='studio'||url!=='#kit-options')assert(paths(html).includes(url),file+' missing '+url);
 assert.deepEqual(html.match(/<(?:form|input|select|textarea|button)\b[^>]*>/g),old.match(/<(?:form|input|select|textarea|button)\b[^>]*>/g));
 output(file,html);
}
const record=source+'paths.json';
if(process.argv.includes('--record'))write(record,JSON.stringify(files,null,2)+'\n');
else assert.deepEqual(files,JSON.parse(read(record)));
console.log('UNITY',Object.keys(pages).length,'pages and',assets.length,'presentation assets',path);
