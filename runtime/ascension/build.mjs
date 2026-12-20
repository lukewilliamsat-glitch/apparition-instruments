import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const src='runtime/ascension/',root='static/',origin='https://apparitioninstruments.co.uk';
const read=p=>fs.readFileSync(p,'utf8'),get=p=>read(root+p),hash=b=>createHash('sha256').update(b).digest('hex'),files={};
function put(p,b){
 assert(!files[p]&&!p.includes('..'));
 fs.mkdirSync(root+p.slice(0,p.lastIndexOf('/')+1),{recursive:true});
 fs.writeFileSync(root+p,b);files[p]=hash(b);
}
function asset(name){
 const bytes=fs.readFileSync(src+name),path='visual/ascension/'+hash(bytes).slice(0,16)+'/'+name;
 put(path,bytes);return '/'+path;
}
const css=asset('focus.css'),logo=asset('apparition-logo.webp'),angel=asset('angel.webp'),violin=asset('the-violinist.webp');
put('_headers',read(src+'headers'));
function edit(s,key,value){assert(s.includes(key),key);return s.replace(key,()=>value)}
const app=get('products/app.mjs');
const patched=edit(edit(app,' try{const pendingOptions='," doc.getElementById('catalogue-offer')?.remove();\n try{const pendingOptions="),
 "status.textContent='';return detail;","status.textContent='';try{publishOffer(doc,detail,title,description)}catch{}return detail;");
const module=patched+'\n'+read(src+'offer.js'),v='asc-'+hash(module).slice(0,14);
put('products/app.mjs',module);
put('storefront/entry.mjs',edit(get('storefront/entry.mjs'),'products/app.mjs?build=completion-1','products/app.mjs?build='+v));
const more=['ai-pots-bourns-a500k','pot-long-alpha-b'];
let xml=get('sitemap.xml');
for(const slug of more){
 const url=origin+'/products/'+slug+'/';
 assert(!xml.includes(url));xml=edit(xml,'</urlset>','<url><loc>'+url+'</loc></url></urlset>');
}
put('sitemap.xml',xml);
const pages=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname.slice(1));
assert.equal(new Set(pages).size,77);
const descriptions={
 'ai-pot-ss-alphamini-a500k':'Alpha A500k mini guitar potentiometer with a short shaft. Check dimensions and fit for a compact control cavity before ordering.',
 'ai-pots-bourns-a500k':'Bourns A500k long-shaft guitar potentiometer. Check shaft dimensions, control layout and current UK availability.',
 'pot-long-alpha-b':'Alpha B500k long-shaft guitar potentiometer. Check dimensions and suitability for your guitar’s control cavity.',
 'pot-short-alpha-a':'Alpha A500k short-shaft guitar potentiometer. Check the shaft length and fitting details for your volume or tone controls.',
 'pot-short-cts-a':'CTS A500k short-shaft guitar potentiometer. Compare fitting details and specifications for your guitar wiring project.',
 'bleed-premium':'UK hand-assembled Sprague Orange Drop treble bleed with a 1 nF capacitor and a 150 kΩ Vishay Dale resistor in parallel for clearer guitar volume roll-off.',
 'bleed-cap':'A capacitor-only treble bleed for passive guitar volume controls. Check the component value and compare it with parallel resistor circuits.',
 'bleed-prs':'PRS-style 180 pF treble bleed for guitar volume controls. Compare capacitor values and check the installation details for your wiring project.',
 'bleed-duncan':'Duncan-style treble bleed with a 1 nF capacitor and 150 kΩ resistor in parallel to retain clarity as you roll back your guitar volume.',
 'cde-022':'CDE 225P Orange Drop 0.022 µF polyester film capacitor for guitar tone controls. Check specifications and compare with 0.047 µF.',
 'cde-047':'CDE 225P Orange Drop 0.047 µF guitar tone capacitor. Compare its response with 0.022 µF and check fit for your guitar wiring.',
 'cde-715p-600':'CDE 715P Orange Drop 0.022 µF 600 V guitar tone capacitor. Check the 223J component specifications and fit before choosing your wiring parts.'
};
for(const dir of [...pages,'products/','products/sbe-600/']){
 const file=dir+'index.html',url=origin+'/'+dir;
 let h=get(file).replace(/^<!DOCTYPE html>\s*<!DOCTYPE html>/i,'<!DOCTYPE html>');
 h=edit(h,'</head>','<link rel="stylesheet" href="'+css+'"></head>');
 h=h.replace(/<img\b[^>]*src="\/assets\/apparition-logo\.png"[^>]*>/g,tag=>tag.replace('src=', 'srcset="'+logo+' 1x" src='));
 if(!dir)h=h.replace('src="/assets/angel.png"','srcset="'+angel+' 1x" src="/assets/angel.png"').replace('src="/assets/the-violinist.png"','srcset="'+violin+' 1x" src="/assets/the-violinist.png"');
 if(dir.startsWith('components/')){
  h=h.replace(/<p class="component-stock">[^<]*<\/p>/g,'').replace(/<div class="component-purchase"><strong>£[\d.]+<\/strong><\/div>/g,'');
 }
 if(dir.startsWith('products/')){
  h=edit(h,'/storefront/entry.mjs?build=completion-1','/storefront/entry.mjs?build='+v).replace('/products/app.mjs?build=completion-1','/products/app.mjs?build='+v);
  const slug=dir.split('/')[1],desc=descriptions[slug];
  if(desc){
   h=h.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,(all,json)=>JSON.parse(json)['@type']==='Product'?'':all);
   h=h.replace(/<div id="product-detail"[^>]*>[\s\S]*?<\/main>/,'<div id="product-detail" data-commercial-system="v1" hidden></div></main>');
   if(slug==='bleed-premium')h=h.replaceAll('Duncan Style Orange Drop Capacitor Treble Bleed 1nF + 150K','Sprague Duncan Style Orange Drop Treble Bleed Kit 1nF + 150K');
   const title=h.match(/<title>(.*?)<\/title>/)[1];
   h=h.replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g,(_,prefix)=>prefix+desc);
   if(!h.includes('property="og:title"')){
    h=edit(h,'</head>','<meta property="og:title" content="'+title+'"><meta property="og:type" content="product"><meta property="og:url" content="'+url+'"><meta property="og:description" content="'+desc+'"><meta name="twitter:card" content="summary"></head>');
   }
   if(!h.includes('"BreadcrumbList"')){
    const items=[['Home','/'],['Components','/components/'],['Potentiometers','/components/potentiometers/'],[title.split(' | ')[0],'/'+dir]];
    const schema={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:origin+path}))};
    h=edit(h,'</head>','<script type="application/ld+json">'+JSON.stringify(schema)+'</script></head>');
   }
   assert(!h.includes('£')&&!h.includes('schema.org/InStock'));
  }
 }
 const target=h.match(/class="skip" href="#([^"]+)"/)?.[1];
 if(target)h=h.replace(new RegExp('<[a-z]+\\b[^>]* id="'+target+'"[^>]*>'),tag=>tag.includes('tabindex=')?tag:tag.slice(0,-1)+' tabindex="-1">');
 put(file,h);
}
const manifest=src+'paths.json';
if(process.argv.includes('--record'))fs.writeFileSync(manifest,JSON.stringify(files,null,2)+'\n');
else assert.deepEqual(files,JSON.parse(read(manifest)));
console.log('ASCENSION',Object.keys(files).length,'outputs',v);
