import fs from 'node:fs';
import {createHash} from 'node:crypto';
const read=file=>fs.readFileSync('static/'+file,'utf8'),write=(file,body)=>fs.writeFileSync('static/'+file,body);
const digest=data=>createHash('sha256').update(data).digest('hex');
const root='runtime/velocity/',rev='velocity-'+digest(fs.readFileSync(root+'build.mjs')).slice(0,16);
const assets='visual/velocity/';
fs.mkdirSync('static/'+assets,{recursive:true});
function patch(path,changes){
 let body=read(path);
 for(const [key,val] of changes){
  const next=body.replace(key,()=>val);
  if(next===body)throw Error(path+' missing '+key);
  body=next;
 }
 write(path,body);
}
// Each 624px WebP was encoded from the public catalogue image whose identity
// names it. A replacement photo immediately falls back to the live path.
for(const file of fs.readdirSync(root+'media').sort())write(assets+file,fs.readFileSync(root+'media/'+file));
const faces=[['Inter','inter'],['Space Grotesk','space-grotesk'],['JetBrains Mono','jetbrains-mono']].map(([family,file])=>
 `@font-face{font-family:"${family}";src:url("/visual/velocity/${file}.woff2") format("woff2");font-weight:400 700;font-style:normal;font-display:swap}`).join('\n');
const ids=[];
for(const file of fs.readdirSync(root+'thumbs').sort()){
 if(!/^[0-9a-f]{64}\.webp$/.test(file))throw Error(file);
 const bytes=fs.readFileSync(root+'thumbs/'+file);
 if(bytes.toString('ascii',8,12)!=='WEBP'||bytes.length>80000)throw Error(file);
 write(assets+file,bytes);ids.push(file.slice(0,64));
}
const previews=`const previews=new Set(${JSON.stringify(ids)});
const previewFor=id=>previews.has(id)?'/visual/velocity/'+id+'.webp':null;
`;
patch('components/catalogue.mjs',[
 ['export let catalogue=[];',previews+'export let catalogue=[];'],
 ['hasImage:!!row.image_identity','hasImage:!!row.image_identity,preview:previewFor(row.image_identity)']
]);
patch('collection/design.mjs',[
 ['void photos.imageFor(p.id).then(value=>','void (p.preview?Promise.resolve(p.preview):photos.imageFor(p.id)).then(value=>'],
 ["{rootMargin:'100px'}","{rootMargin:'32px'}"],
 ["main.replaceChildren(intro,nav,layout,dialog);",`const sectionHeading=el('h2','velocity-sr','Browse components');main.replaceChildren(intro,nav,sectionHeading,layout,dialog);`]
]);
// Fetch kit metadata only. Preserve all pricing columns, component resolution
// and approval checks. Keep current product detail photos at full resolution.
patch('backend/component-data.mjs',[
 ['export function createPublicComponentRepository',previews+'export function createPublicComponentRepository'],
 ["return (await (includeImages?",`if(includeImages&&globalThis.document?.getElementById('kit-options')){
    const rows=await readPublicRows({config,request},'catalogue_delivery_v2','?select='+technicalColumns+',image_identity'+filter,'Kit components');
    return rows.map(row=>{
     if(!Number.isSafeInteger(row.stock)||row.stock<0)throw Error('Invalid component stock.');
     return componentFromRow({...row,image:previewFor(row.image_identity),active:true},{quantity:row.stock});
    });
   }
   return (await (includeImages?`]
]);
patch('les-paul-kits/kits.mjs',[
 ['{catalogue,refreshCatalogue}', '{catalogue,catalogueOptions}'],
 [/import \{createPublicOptionRepository\}[^\n]+\nawait refreshCatalogue\(\);\nlet catalogueOptions=[^\n]+/,'']
]);
patch('backend/public-read.mjs',[
 ["const response=await request(url,{cache:'no-store',headers:{apikey:config.publishableKey,Accept:'application/json'}});",`const kit=!!globalThis.document?.getElementById('kit-options')&&request===globalThis.fetch;
 const get=()=>request(url,{cache:'no-store',...(kit?{signal:AbortSignal.timeout(6000)}:{}),headers:{apikey:config.publishableKey,Accept:'application/json'}});
 let response;
 try{response=await get();}catch(error){if(!kit)throw error;}
 if(kit&&(!response||[502,503,504].includes(response.status))){
  await new Promise(resolve=>setTimeout(resolve,350));response=await get();
 }`]
]);
patch('wiring-kits/builder-entry.mjs',[
 ['sentinel77a-c1',rev],['coronation122a-links',rev]
]);
patch('wiring-kits/builder-entry.mjs',[
 ['else await startKitBuilder(slug,{repository});',`else await startKitBuilder(slug,{repository:family?{builder:async()=>family}:repository});`]
]);
patch('wiring-kits/family-repository.mjs',[['coronation122a-links',rev]]);
patch('wiring-kits/builder-shell.mjs',[
 ["status.textContent=message;",`status.textContent=message+' ';const retry=status.ownerDocument?.createElement('button');
 if(retry){retry.type='button';retry.textContent='Try again';retry.onclick=()=>location.reload();status.append(retry);}`],
 ["if(main)main.hidden=false;", "if(main)main.hidden=false;status?.closest?.('.v-kit-loading')?.remove();"],
 ["return fail('This Wiring Kit Builder could not be loaded. '+error.message);","return fail('We could not verify the kit options and prices. Please try again.');"]
]);
// The original scenes start on exploration. This avoids forcing users who go
// straight to a product to compile shaders or decode all the 3D geometry.
const intent=`function onExplore(target,fn){
 const controller=new AbortController(),signal=controller.signal;
 const run=()=>{controller.abort();fn();};
 for(const event of ['pointerdown','keydown','pointermove','focusin'])target.addEventListener(event,run,{passive:true,signal});
 addEventListener('scroll',run,{passive:true,signal});
}`;
patch('assets/bleed115d/home.mjs',[
 ['const root=',intent+'\nconst root='],
 ["if(visible&&!starting){",'if(visible&&explored&&!starting){'],
 ["$('#ph-stage').addEventListener('keydown',event=>{", "let pendingTurn=0;$('#ph-stage').addEventListener('keydown',event=>{"],
 ["scene?.rotate(event.key==='ArrowLeft'?-.2:.2);","const angle=event.key==='ArrowLeft'?-.2:.2;if(scene)scene.rotate(angle);else pendingTurn+=angle;"],
 ['new IntersectionObserver(entries=>{',`let explored=false;
 onExplore(root,()=>{explored=true;if(visible)start();});
 new IntersectionObserver(entries=>{`],
 ["applyMotion();scene.setVisible(visible);measure();","applyMotion();scene.setVisible(visible);scene.inspect(root.dataset.inspection);if(pendingTurn)scene.rotate(pendingTurn);measure();"],
 ["if(starting)return;","if(starting||document.hidden)return;"],
 ["root.dataset.state='ready';","requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!failed)root.dataset.state='ready';}));"]
]);
patch('visual/immersion/workshop.mjs',[
 ['B=innerWidth<790?1.45:1.85','B=innerWidth<790?1.15:1.5'],
 ['e===0||e>=15.4','e===0||e>=30'],
 ['if(!s){O||l0();return}', 'if(!s){explored&&!O&&l0();return}'],
 ['function z(){',intent+';let explored=false;onExplore(document.querySelector("main"),()=>{explored=true;C()});function z(){']
]);
// Flatten same-origin stylesheet chains in cascade order. Rebase all relative
// assets against the owning file. Leave media-specific links intact.
const url=(href,file)=>new URL(href,'https://local.test/'+file);
const local=(href,file)=>url(href,file).pathname.slice(1);
function css(file,fonts){
 let body=read(file);
 body=body.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g,(all,q,ref)=>{
  if(/^(?:%23|#|\/|https?:|data:)/.test(ref))return all;
  const u=url(ref,file);return 'url("'+u.pathname+u.search+u.hash+'")';
 });
 return body.replace(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;/g,(all,ref)=>{
  if(ref.startsWith('https://fonts.googleapis.com/')){fonts.add(ref);return '';}
  if(!ref.startsWith('/'))throw Error('CSS import '+ref);
  return css(local(ref,file),fonts);
 });
}
const sr='.forge-inspector-section h3.velocity-sr{display:block!important}.velocity-sr{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%);white-space:nowrap;border:0}';
const post=`#ph-home .v-poster{position:absolute;inset:6% 2% 6% auto;width:64%;height:88%;object-fit:contain;pointer-events:none;mask-image:radial-gradient(ellipse closest-side,#000 62%,transparent 100%);transition:opacity .35s}
#ph-home[data-state=ready] .v-poster{opacity:0}
#ph-home[data-state=preview] .ph-loading{display:none}
@media(max-width:820px){#ph-home .v-poster{inset:0;width:100%;height:100%}}
@media(prefers-reduced-motion:reduce){#ph-home .v-poster{transition:none}}`;
const wait=`body[data-unity] .wc-pending.collection-pending,.kit-page .v-kit-loading{min-height:100svh;align-content:start;box-sizing:border-box}
.kit-page .v-kit-loading{padding:clamp(24px,5vw,80px) 6%;background:var(--u-stage);color:var(--u-cream)}
.v-kit-loading h1{font:400 clamp(32px,4vw,58px)/1.08 var(--u-serif)}
#builder-status{margin:20px 0;padding:0;color:inherit}
#builder-status button{background:var(--u-gold);padding:.65rem 1rem;color:#181510;cursor:pointer}
.v-kit-loading:after{content:"";display:block;border:1px solid #dec38e40;background:linear-gradient(140deg,#dec38e08,#dec38e02);height:32vh;margin-top:2rem}`;
for(const route of ['','components/','les-paul-kits/','interactive-tools/','circuit-forge/']){
 const file=route+'index.html',fonts=new Set(),styles=[];
 let body=read(file).replace(/<link rel="stylesheet" href="([^"]+)"\s*\/?\s*>/g,(tag,ref)=>{
  if(!ref.includes('.css')||ref.startsWith('https:')||ref.includes('architect-'))return tag;
  styles.push(css(local(ref,file),fonts));return styles.length===1?'<!--v-sheet-->':'';
 });
 if(styles.length<5)throw Error('Sheet count '+file);
 const sheet=[faces,...styles,sr,route===''?post:wait].join('\n');
 const path=assets+digest(sheet).slice(0,16)+'.css';
 write(path,sheet);
 if(fonts.size!==1)throw Error('Font import changed');
 body=body.replace('<!--v-sheet-->','<link rel="stylesheet" href="/'+path+'">');
 const preload=[];
 if(route===''){
  body=body.replace('data-state="loading"','data-state="preview"').replace('/bleed115d/home.mjs?v=118','/bleed115d/home.mjs?v='+rev)
    .replace('<canvas id="ph-world"','<img class="v-poster" src="/visual/immersion/kit.webp?v=sv6" srcset="/visual/velocity/harness.webp 720w, /visual/immersion/kit.webp?v=sv6 1152w" sizes="(max-width:820px) 100vw, 58vw" width="1152" height="768" alt="" fetchpriority="high"><canvas id="ph-world"');
 }
 if(route==='interactive-tools/')body=body.replace('src="/visual/spectre/pickup.webp"', 'src="/visual/spectre/pickup.webp" srcset="/visual/velocity/pickup.webp 720w, /visual/spectre/pickup.webp 1110w" sizes="(max-width:820px) 100vw, 56vw"').replace('workshop.mjs?v=sv6' ,'workshop.mjs?v='+rev);
 if(route==='components/'){
  body=body.replace('</head>','<link rel="preload" as="image" href="/visual/mastercraft/cap.webp"></head>');
  preload.push('collection/design.mjs?build=completion-1','components/cards.mjs?build=completion-1');
 }
 if(route==='les-paul-kits/'){
  body=body.replace('builder-entry.mjs?build=coronation122a-links','builder-entry.mjs?build='+rev)
  .replace(/<p id="builder-status".*?<\/p>/,'<div role="main" class="v-kit-loading"><h1>Build your Les Paul harness.</h1><p id="builder-status" role="status">Checking options, stock and prices…</p><a href="/wiring-kits/">Back to wiring kits</a></div>');
  preload.push('wiring-kits/family-repository.mjs?build='+rev,'wiring-kits/kit-data.mjs?build=sentinel77a-c1','les-paul-kits/config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','les-paul-kits/kits.mjs?build='+rev,'admin/component-repository.mjs?build=sentinel77a-c1','backend/public-read.mjs?build=sentinel77a-c1');
 }
 if(route==='circuit-forge/'){
  body=body.replace('<h3>Inspection</h3>','<h3 class="velocity-sr">Inspection</h3>').replace('const minimum=reduced?0:800','const minimum=0').replace('document.fonts.ready,new Promise','new Promise');
  // Prioritise the entry and let the browser schedule its imports.
  body=body.replace('/circuit-forge/app.mjs?v=architect-830ca0e6a1bc7aa7','/circuit-forge/app.mjs?v=architect-830ca0e6a1bc7aa7-'+rev);
  preload.push('circuit-forge/app.mjs?v=architect-830ca0e6a1bc7aa7-'+rev);
 }
 const links=[...new Set(preload)].map(p=>'<link rel="modulepreload" href="/'+p+'">').join('');
 write(file,body.replace('</head>',links+'</head>'));
}
// Each option used to run the same electrical resolver for pricing, availability,
// labels and details. Reuse exactly one result per option per render.
patch('les-paul-kits/fields.mjs',[
 ['function optionPrice(state,group,value){','function optionPrice(current,candidate,group){'],
 ['const current=resolveLesPaulKit(state),candidate=resolveLesPaulKit({...state,[group]:value}),key=', 'const key='],
 ['function optionOutOfStock(state,group,value){const candidate=resolveLesPaulKit({...state,[group]:value}),roles=', 'function optionOutOfStock(candidate,group){const roles='],
 ['let number=0;', 'let number=0;const original=resolveLesPaulKit(defaults);'],
 ['optionPrice(defaults,name,id)','optionPrice(original,resolved,name)'],
 ['optionOutOfStock(defaults,name,id)','optionOutOfStock(resolved,name)'],
 ['optionPrice(state,name,state[name])','optionPrice(resolved,resolved,name)'],
 ["const price=input.closest('.choice-with-info')", "const choice=state[name]===input.value?resolved:resolveLesPaulKit({...state,[name]:input.value});const price=input.closest('.choice-with-info')"],
 ['optionPrice(state,name,input.value)','optionPrice(resolved,choice,name)'],
 ['optionOutOfStock(state,name,input.value)','optionOutOfStock(choice,name)'],
 ['choiceDetails(state,name,input.value,options)','choiceDetails(state,name,input.value,options,choice)'],
 ['choice-details.mjs?v=115c','choice-details.mjs?v='+rev]
]);
patch('les-paul-kits/choice-details.mjs',[
 ['function choiceDetails(state,group,value,options=[])','function choiceDetails(state,group,value,options=[],resolved)'],
 ['const candidate=resolveLesPaulKit','const candidate=resolved??resolveLesPaulKit']
]);
patch('les-paul-kits/kits.mjs',[
 ['fields.mjs?v=115c','fields.mjs?v='+rev],['choice-details.mjs?v=115c','choice-details.mjs?v='+rev],
 ['renderKitFields(form);',`renderKitFields(form);
if(globalThis.scheduler?.yield)await scheduler.yield();`]
]);
// Precomputed corner samples remove synchronous GPU readback for these exact
// photos only. An updated photo still uses the live sampling and delivery path.
patch('collection/design.mjs',[
 ['host.replaceChildren(img);frame(host,img);',`host.replaceChildren(img);
 if(p.preview){
  const key=p.preview.split('/').pop().slice(0,8);
  host.dataset.surface=({ '71a778dd':'clear','4ee87f86':'slate','ab767621':'slate' })[key]||'ivory';
 }else frame(host,img);`]
]);

// Keep the loading surface in place until the panel, circuit and shell are
// mounted. Yield between these phases without changing the calculation path.
patch('circuit-forge/app.mjs',[
 ['instrumentPanel=mountInstrumentPanel(', 'if(globalThis.scheduler?.yield)await scheduler.yield();\ninstrumentPanel=mountInstrumentPanel('],
 ['if(render())window.__forgeEntry?.ready();else window.__forgeEntry?.fail();',`if(globalThis.scheduler?.yield)await scheduler.yield();
const circuitReady=render();
if(globalThis.scheduler?.yield)await scheduler.yield();`],
 ["if(initialMode==='signal')setWorkspaceMode('signal');","if(initialMode==='signal')setWorkspaceMode('signal');\nif(circuitReady)window.__forgeEntry?.ready();else window.__forgeEntry?.fail();"]
]);
