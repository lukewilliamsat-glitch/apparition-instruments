import {build} from '../spectre/node_modules/esbuild/lib/main.js';
import {readFileSync as read,writeFileSync as write,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('.',import.meta.url));
const base='visual/mastercraft/',out='static/'+base;
const kit='wiring-kits/index.html',workshop='interactive-tools/index.html';
const sha=b=>createHash('sha256').update(b).digest('hex');
const html=read('static/'+kit,'utf8'),tools=read('static/'+workshop,'utf8');
assert.equal(sha(html),'b2ae14ce5530aa79702b890570568b07325b299e61d24aff3b8d31291fc0bf3e');
assert.equal(sha(tools),'dd4eefbfba17374e37139876476060a5f309aa468e95ab9b7e2a3046655b479e');
assert(!existsSync(out),'Start from the sealed SPECTRE VI bundle');
const posters=['hero','open','lp','rear','sg','dc','st','pot','cap','bleed'];
const url=name=>'/'+base+name;
const pic=(id,alt,width,height,priority=false)=>`<img src="${url(id+'.webp')}" width="${width}" height="${height}" alt="${alt}" ${priority?'fetchpriority="high"':'loading="lazy"'} decoding="async">`;
const choice=(id,alt,alt2,options,other)=>`<div class="mc-view" data-view="${id}">
 <div class="mc-window">${pic(id,alt,id==='hero'?1152:1260,id==='hero'?768:840,id==='hero')}</div>
 <div class="mc-tools" hidden>
 <div role="group" aria-label="${id==='hero'?'Harness view':'Guitar view'}" class="mc-switch" data-alt="${alt2}" data-other="${url(other+'.webp')}">
 ${options.map((v,i)=>`<button type="button" aria-pressed="${i===0}">${v}</button>`).join('')}
 </div><button type="button" hidden class="mc-pause" aria-label="Pause motion"></button></div></div>`;
const marks=[['NECK VOL',28,66,195,204],['NECK TONE',872,66,651,155],['BRIDGE VOL',28,558,182,423],['BRIDGE TONE',872,558,707,359]];
const annotations=`<svg class="mc-arrows" viewBox="0 0 900 600" aria-hidden="true">${marks.map(([name,x,y,u,v],i)=>{
 const end=x+(i%2?-1:1)*118,height=y+(i<2?12:-27);
 return `<g><text x="${x}" y="${y}" text-anchor="${i%2?'end':'start'}">${name}</text><path d="M${x} ${height}H${end}L${u} ${v}"/><circle cx="${u}" cy="${v}" r="4"/></g>`;
}).join('')}</svg>`;
const plate=`<figure class="rf-plate vc-art">
 ${choice('hero','Four CTS controls and two Orange Drop tone capacitors viewed from the rear','Exploded view with the two tone capacitors lifted from the controls',['Assembled','Exploded'],'open').replace('</div>',annotations+'</div>')}
 <figcaption><span>Fig. 01</span>Les Paul style &nbsp; / &nbsp; Rear view</figcaption></figure>`;
const feature=`<div class="rf-drawing">
 ${choice('lp','Sunburst single-cut guitar with two humbuckers and four controls','Rear cavity showing the two volume and two tone controls in the harness',['Front','Inside the cavity'],'rear')}
 <small>LP &nbsp; / &nbsp; Two volume &nbsp; · &nbsp; Two tone</small></div>`;
const components=[
 ['pot','CTS split-shaft potentiometer','Controls','Potentiometers','Match the shaft length to your guitar top and the splines to your knobs.','CTS split shaft','Check the mounting depth and knob fit before you choose the shaft length.'],
 ['cap','Orange Drop CDE 715P 0.022 µF tone capacitor','Tone','Tone capacitors','Choose a value for each pickup to shape how much treble rolls off as you turn down the tone.','CDE 715P · 0.022 µF','The 223 marking identifies a 22 nF capacitor. Your chosen value can be different for each pickup.'],
 ['bleed','Orange Drop 1 nF capacitor and pink Dale 150 kΩ resistor wired in parallel','Volume','Treble bleeds','Add an optional circuit to retain high frequencies as you lower the volume.','Premium Orange Drop · 1 nF + 150 kΩ','The Dale resistor sits in parallel with the capacitor. Both leads wrap around the capacitor legs before soldering.']
];
const cards=components.map(([id,alt,kind,title,copy,label,detail],i)=>`<article>
 <div class="rf-detail"><div class="mc-specimen">${pic(id,alt,900,600)}</div>
 <small>0${i+1} / ${kind}</small><button type="button" hidden class="mc-loupe" data-model="${id}" aria-haspopup="dialog" aria-label="Inspect ${alt}" data-title="${label}" data-detail="${detail}"></button></div>
 <div class="rf-note"><h3>${title}</h3><p>${copy}</p></div></article>`).join('\n');
const inspector=`<dialog class="mc-inspect" aria-labelledby="mc-title"><form method="dialog"><button aria-label="Close inspection" class="mc-close" autofocus>×</button></form>
 <div class="mc-view"><div class="mc-window"></div><button type="button" hidden class="mc-pause" aria-label="Pause motion"></button></div>
 <div class="mc-caption"><small>Component detail</small><h3 id="mc-title"></h3><p></p></div></dialog>`;
const landing=html.replace(/^<!DOCTYPE html>\n<!DOCTYPE html>/,'<!DOCTYPE html>')
 .replaceAll(' ↗','<span class="mc-arrow" aria-hidden="true"></span>')
 .replace('</head>',`<link rel="stylesheet" href="${url('collection.css')}"><script type="module" src="${url('collection.mjs')}"></script></head>`)
 .replace('class="vc-collection"','class="vc-collection mc-collection"')
 .replace(/<figure class="rf-plate vc-art">.*?<\/figure>/s,plate)
 .replace(/<div class="rf-drawing">.*?<\/div>/s,feature)
 .replace(/<div class="vc-cards">.*?<\/article><\/div><\/section>/s,`<div class="vc-cards">${cards}</div>${inspector}</section>`)
 .replace(/<img loading="lazy" alt="" src="\/visual\/reforged\/(singlecut|doublecut|offset)\.svg">/g,
  (_,name)=>pic(({singlecut:'sg',doublecut:'dc',offset:'st'})[name],'',900,540));
const interactive=tools.replace('</head>',`<script type="module" src="${url('flow.mjs')}"></script></head>`);
const links=source=>source.match(/<a\b[^>]*>/g);
for(const [old,updated] of [[tools,interactive],[html,landing]]){
 assert.notEqual(old,updated);assert.deepEqual(links(old),links(updated));
}
assert(!landing.includes('/visual/reforged/harness.svg'));
assert.equal((landing.match(/class="mc-loupe"/g)||[]).length,3);
mkdirSync(out,{recursive:true});
const files=['collection.css','collection.mjs','flow.mjs',...posters.map(i=>i+'.webp')];
for(const f of files){
 if(f.endsWith('webp'))assert(landing.includes(url(f)));
 copyFileSync(dir+f,out+f);
}
const license=read('static/assets/phantasm-home109/MESHOPT-LICENSE.txt','utf8');
await build({absWorkingDir:dir,entryPoints:['showroom.mjs'],outfile:dir+'../../'+out+'showroom.mjs',
 nodePaths:[dir+'../spectre/node_modules'],format:'esm',bundle:true,target:'es2020',minify:true,
 loader:{'.woff2':'dataurl'},legalComments:'inline',banner:{js:'/*! '+license+' */'}});
write('static/'+kit,landing);write('static/'+workshop,interactive);
const fileset=[kit,workshop,...[...files,'showroom.mjs'].map(f=>base+f)];
const digests=Object.fromEntries(fileset.map(f=>[f,sha(read('static/'+f))]));
if(process.argv.includes('--record'))write(dir+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(read(dir+'paths.json','utf8')));
console.log('Preserved',links(html).length,'Harness Collection and',links(tools).length,'Workshop links');
