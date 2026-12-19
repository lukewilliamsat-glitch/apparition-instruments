// Presentation-only overlay on the sealed UNITY I–III storefront.
import {readdirSync,readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('.',import.meta.url));
const hash=data=>createHash('sha256').update(data).digest('hex');
const names=['public.css','journey.css','journey.mjs','bench.css','bench.mjs','guide.mjs'];
const folder='visual/convergence/'+hash(names.map(n=>hash(read(dir+n))).join('')).slice(0,16)+'/';
const unity='/visual/unity/3adacb86068fecc3/';
const files={};
function emit(path,bytes){write('static/'+path,bytes);files[path]=hash(bytes)}
mkdirSync('static/'+folder,{recursive:true});
for(const n of names)emit(folder+n,read(dir+n));
for(const n of ['common.css','navigation.mjs'])assert(existsSync('static'+unity+n));
const sheet=file=>'<link rel="stylesheet" href="'+file+'">';
const script=file=>'<script type="module" src="'+file+'"></script>';
const journey=new Map([['basket','basket'],['checkout','checkout'],['checkout/success','status'],['account','account'],['account/order','order']]);
const bench=new Map([['circuit-forge','forge'],['wiring-generator','wire'],['treble-bleed-designer','bleed']]);
function shop(html,page){
 const title={
  basket:['Your <em>basket.</em>','Review your selections. Your basket is saved in this browser on this device.'],
  checkout:['Review <em>your order.</em>','Choose UK delivery here. Stripe will collect your address and payment details.'],
  status:['Order <em>status.</em>','']
 };
 if(title[page]){
  const i=['basket','checkout','status'].indexOf(page);
  const steps=['Basket','Review','Payment status'].map((name,k)=>'<li'+(i===k?' aria-current="step"':'')+'><span aria-hidden="true">0'+(k+1)+'</span>'+name+'</li>').join('');
  const [name,copy]=title[page];
  const head='<div class="page-intro compact-intro"><div><h1>'+name+'</h1>'+(copy?'<p>'+copy+'</p>':'')+'</div><ol class="cv-steps" aria-label="Order progress">'+steps+'</ol></div>';
  html=html.replace(/<div class="page-intro compact-intro">[\s\S]*?<\/div>(?:<div class="checkout-notice">[\s\S]*?<\/div>)?/,head);
  assert(html.includes('cv-steps')&&!html.includes('checkout-notice'));
 }
 if(page==='status'){
  html=html.replace('<a class="button" href="/wiring-kits/">Explore Apparition</a>','<nav class="cv-follow" aria-label="Order links"><a href="/account/">My account</a><a href="/basket/">View basket</a><a href="/contact/">Contact us</a><a class="button" href="/wiring-kits/">Explore Apparition</a></nav>');
 }
 if(page==='account'){
  html=html.replace('APPARITION / ACCOUNT','Apparition Instruments').replace('My Account.</h1>','My <em>account.</em></h1>').replace('View your Orders and follow their progress, from confirmation through dispatch.','Follow your orders from confirmation to dispatch.').replace('</main>','<aside class="cv-support"><h2>Need help with an order?</h2><p>If you have an order reference, include it when you get in touch.</p><a href="/contact/">Contact the workshop →</a></aside></main>');
 }
 return html;
}
function tools(html,page){
 if(page==='bleed')html=html.replace('APPARITION / ELECTRICAL MODELLING','Signal Workshop &nbsp; / &nbsp; Response').replace('Treble Bleed Designer</h1>','Treble Bleed <em>Designer</em></h1>').replace('Change the network. Turn down the volume. See how the electrical response changes.','Change the network and roll back the volume to compare the response.').replace('Starting values are editable modelling examples, not specifications for a particular pickup or product.','Starting values are examples. Use your own measurements for a closer comparison.').replace('← Back to Interactive Tools','← All tools');
 if(page==='wire')html=html.replace('<main class="generator-main">','<main class="generator-main" id="main">').replace('APPARITION / ENGINEERING TOOLS','Signal Workshop &nbsp; / &nbsp; Wiring').replace('Wiring Diagram Generator</h1>','Wiring Diagram <em>Generator</em></h1>').replace('← Back to Interactive Tools','← All tools').replace('<span class="generator-version">ILLUSTRATED CIRCUIT WORKBENCH</span>','');
 return html;
}
const controls=html=>html.match(/<(?:form|input|select|option|textarea|button)\b[^>]*>/g);
const links=html=>[...html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g)].map(m=>m[1]);
const pages=readdirSync('static',{recursive:true}).filter(p=>p.endsWith('/index.html')&&!p.startsWith('admin/')).sort();
for(const file of pages){
 const old=read('static/'+file,'utf8');
 if(!/<body class="[^"]*\bsite-ui\b/.test(old)||old.includes('data-unity='))continue;
 const route=file.slice(0,-11),page=journey.get(route)||bench.get(route)||'public';
 const group=journey.has(route)?'journey':bench.has(route)?'bench':null;
 const head=sheet(unity+'common.css')+script(unity+'navigation.mjs')+sheet('/'+folder+'public.css')+(group?sheet('/'+folder+group+'.css')+script('/'+folder+group+'.mjs'):'');
 const section=route.startsWith('luthier-hub/')?'guide':route.split('/')[0];
 let html=old.replace('<body ',`<body data-unity="${page}" data-cv="${section}" `).replace('</head>',head+'</head>');
 if(route==='wiring-kits/help-me-choose'){
  const source='../../wiring-kits/help-me-choose/guide.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
  assert(html.includes(source));
  html=html.replace(source,'/'+folder+'guide.mjs');
 }
 if(group==='journey')html=shop(html,page);
 if(group==='bench')html=tools(html,page);
 assert(html.includes(head)&&html.includes('data-cv=')&&html.includes('class="site-header"'));
 assert.deepEqual(controls(html),controls(old),file);
 for(const url of links(old))assert(links(html).includes(url),file+' missing '+url);
 assert.deepEqual(html.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g),old.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g));
 emit(file,html);
}
assert.equal(Object.keys(files).length,67+names.length);
for(const route of [...journey.keys(),...bench.keys()])assert(files[route+'/index.html']);
const manifest=dir+'paths.json';
if(process.argv.includes('--record'))write(manifest,JSON.stringify(files,null,2)+'\n');
else assert.deepEqual(files,JSON.parse(read(manifest)));
console.log('CONVERGENCE verified 67 pages, unchanged form controls and original links',folder);
