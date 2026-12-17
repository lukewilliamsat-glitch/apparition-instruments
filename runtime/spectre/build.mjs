import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const src=fileURLToPath(new URL('.',import.meta.url));
const root='static/', page=root+'interactive-tools/index.html', path='visual/spectre/', out=root+path;
const hash=x=>createHash('sha256').update(x).digest('hex');
const base=readFileSync(page,'utf8');
assert.equal(hash(base),'028938255d01e270c8e906116bb1f29e6fe0ba23b51529c6be33513d5472efd1','Review any concurrent Workshop change before applying the hero');
mkdirSync(out,{recursive:true});
const prefix='/'+path;
const markup=`<figure class="rf-plate it-motion spectre" aria-label="Apparition humbucker and illustrative signal field">
 <div class="sp-window"><img alt="A black twin-coil pickup with gold Apparition lettering, surrounded by flowing gold signal waves" width="1110" height="740" src="${prefix}pickup.webp" fetchpriority="high"><canvas aria-hidden="true"></canvas></div>
 <figcaption><span>Fig. 01</span>Pickup &nbsp; / &nbsp; Signal path</figcaption>
 <button type="button" class="sp-pause" hidden aria-label="Pause animation" title="Pause animation"><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M4 2h3v12H4zM10 2h3v12h-3z"/><path d="M4 1.6 14 8 4 14.4Z"/></svg></button>
</figure>`;
const html=base.replace('Open Signal Forge ↗','Open Signal Forge<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M3 13 13 3M4 3h9v9"/></svg>').replace(/<figure class="rf-plate it-motion">[\s\S]*?<\/figure>/,markup)
  .replace('</head>',`<link rel="stylesheet" href="${prefix}stage.css"><script type="module" src="${prefix}boot.mjs"></script></head>`);
assert(html.includes(markup)&&html.includes('spectre/boot.mjs'));
const links=s=>s.match(/<a\b[^>]+>/g);
assert.deepEqual(links(html),links(base));
writeFileSync(page,html);
for(const file of ['boot.mjs','stage.css','pickup.webp'])copyFileSync(src+file,out+file);
for(const [p,name] of [['three','three'],['@fontsource/unifrakturmaguntia','unifraktur']])
  copyFileSync(src+'node_modules/'+p+'/LICENSE',out+name+'-license.txt');
await build({absWorkingDir:src,entryPoints:['stage.mjs'],bundle:true,minify:true,format:'esm',target:'es2020',loader:{'.woff2':'dataurl'},outfile:fileURLToPath(new URL('../../'+out+'stage.mjs',import.meta.url)),legalComments:'inline'});
const files=['interactive-tools/index.html',...['stage.mjs','boot.mjs','stage.css','pickup.webp','three-license.txt','unifraktur-license.txt'].map(s=>path+s)];
const digests=Object.fromEntries(files.map(p=>[p,hash(readFileSync(root+p))]));
if(process.argv.includes('--record'))writeFileSync(src+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(readFileSync(src+'paths.json','utf8')));
