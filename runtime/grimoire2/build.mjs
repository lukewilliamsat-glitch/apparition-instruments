import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {notes,routes,additions} from './content.mjs';
import {esc,home,bench,onward} from './templates.mjs';
import {fieldGuide} from './worksheets.mjs';
import {trials} from './experiments.mjs';
const root='static/',src='runtime/grimoire2/',read=p=>fs.readFileSync(p,'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex'),origin='https://apparitioninstruments.co.uk';
const rev='grimoire-'+sha(fs.readdirSync(src).filter(n=>/\.(mjs|css)$/.test(n)&&!n.startsWith('test')).sort().map(f=>read(src+f)).join('\n')).slice(0,16);
const manifest={},json=x=>JSON.stringify(x,null,2)+'\n';
function put(p,value){
 fs.mkdirSync(path.dirname(root+p),{recursive:true});fs.writeFileSync(root+p,value);manifest[p]=sha(value);
}
function edit(s,before,after){
 assert.equal(s.split(before).length,2,before.slice(0,100));return s.replace(before,()=>after);
}
const base=read(root+'grimoire/index.html').replace('<link rel="stylesheet" href="/grimoire/grimoire.css">',''),knowledge=JSON.parse(read(root+'luthier-hub/knowledge.json')),discovery=JSON.parse(read(root+'luthier-hub/discovery.json'));
const published=knowledge.guides;
assert.equal(published.length,31);
const newGuides=additions.map(a=>({id:a.id,title:a.title,canonical:origin+'/luthier-hub/'+a.slug+'/',category:a.category,
 primary_intent:a.id,related:a.related,tools:a.tools,components:a.components,reading_minutes:4}));
const all=[...published,...newGuides];
const paths=Object.fromEntries(all.map(a=>[a.id,new URL(a.canonical).pathname]));
paths.titles=Object.fromEntries(all.map(a=>[a.id,a.title]));
assert.deepEqual(new Set(Object.keys(notes)),new Set(all.map(a=>a.id)));
const trails=routes.map(r=>({id:r.id,tag:r.tag,steps:r.steps.map(id=>{assert(paths[id]);return {id,title:paths.titles[id],url:paths[id]}})}));
put('grimoire/trails.mjs','export const trails='+JSON.stringify(trails)+';\n');
for(const x of Object.values(trials))x.guide=paths[x.link];
put('grimoire/trials.mjs','export const trials='+JSON.stringify(trials)+';\n');
for(const f of ['numbers.mjs','plot.mjs','library.mjs'])put('grimoire/'+f,read(src+f).replace(/'\.\/(numbers|trials|trails|plot)\.mjs'/g,(_,k)=>"'./"+k+".mjs?v="+rev+"'"));
put('grimoire/field.css',read(src+'field.css'));
const client='<link rel="stylesheet" href="/grimoire/field.css?v='+rev+'"><script type="module" src="/grimoire/library.mjs?v='+rev+'"></script>';
const meta=(s,title,desc,url,schema)=>{
 s=s.replace(/<title>.*?<\/title>/,'<title>'+esc(title)+'</title>');
 for(const [key,value] of [['name="description"',desc],['property="og:description"',desc],['property="og:title"',title],['property="og:url"',url]]){
  const pattern=new RegExp('<meta '+key+' content="[^"]*">');assert(pattern.test(s),key);
  s=s.replace(pattern,()=>'<meta '+key+' content="'+esc(value)+'">');
 }
 s=edit(s,'<link rel="canonical" href="'+origin+'/grimoire/">','<link rel="canonical" href="'+url+'">');
 const ld=JSON.stringify({'@context':'https://schema.org',...schema}).replaceAll('<','\\u003c');
 return edit(s,'</head>',client+'<script type="application/ld+json">'+ld+'</script></head>');
};
function shell(main){
 return base.slice(0,base.indexOf('<main '))+main+base.slice(base.indexOf('</main>')+7);
}
const gtitle='Grimoire | Guitar wiring guides & component comparisons',gurl=origin+'/grimoire/';
const heading='Learn how guitar wiring works, compare a pair of circuits, decode a tone capacitor and follow a fault from pickup to jack.';
put('grimoire/index.html',meta(shell(home(all,paths)),gtitle,heading,gurl,{'@type':'CollectionPage',name:gtitle,url:gurl,description:heading,
 mainEntity:{'@type':'ItemList',numberOfItems:all.length,itemListElement:all.map((a,i)=>({'@type':'ListItem',position:i+1,name:a.title,url:a.canonical}))}}));
function attach(html,a){
 const main=html.match(/<main\b[^>]*>/)[0];
 html=edit(html,main,main+bench(a,paths));
 return edit(html,'</main>',onward(a,paths)+'</main>');
}
for(const a of published){
 const p=paths[a.id].slice(1)+'index.html',s=read(root+p);
 assert(s.includes('href="'+a.canonical+'"'),a.id);
 put(p,attach(edit(s,'</head>',client+'</head>'),a));
}
let map=read(root+'sitemap.xml'),hub=read(root+'luthier-hub/index.html');
const categories={};
for(const [i,a] of newGuides.entries()){
 const guide=additions[i],summary=notes[a.id][1],url=a.canonical;
 assert(!fs.existsSync(root+paths[a.id].slice(1)+'index.html'));
 const body=attach(shell(fieldGuide(guide)).replaceAll('="../','="/').replace('data-cv="grimoire"','data-cv="guide"'),a);
 const html=meta(body,a.title+' | Apparition Instruments',summary,url,{
  '@type':'Article',headline:a.title,description:summary,url,inLanguage:'en-GB',mainEntityOfPage:url,datePublished:'2026-12-20',
  author:{'@type':'Organization',name:'Apparition Instruments',url:origin+'/'},citation:guide.refs.map(x=>x[1])
 });
 put(paths[a.id].slice(1)+'index.html',html);
 const category='luthier-hub/categories/'+a.category+'/index.html',label=esc(guide.label),search=esc([a.title,summary,notes[a.id][2]].join(' '));
 const contents='<p class="hub-label">'+label+'</p><h3><a href="'+paths[a.id]+'">'+esc(a.title)+'</a></h3><p>'+esc(summary)+'</p>';
 hub=edit(hub,'<!-- KNOWLEDGE V3 CARDS END -->','<article class="hub-card knowledge-index-card" data-topic="'+guide.topic+'" data-search="'+search+'">'+contents+'</article><!-- KNOWLEDGE V3 CARDS END -->');
 const input=categories[category]||read(root+category);
 const list=input.match(/<ol class="hub-guide-list">[\s\S]*?<\/ol>/)[0];
 categories[category]=edit(input,list,list.slice(0,-5)+'<li data-topic="'+a.category+'" data-search="'+search+'"><div>'+contents+'</div></li></ol>');
 map=edit(map,'</urlset>','<url><loc>'+url+'</loc></url></urlset>');
 const existing=discovery.intents.find(x=>x.category?.id===a.category&&x.component);
 discovery.intents.push({guide:a.id,queries:[a.title],id:a.id,primary:{id:a.id,canonical:url},
  supporting:a.related.map(id=>({id,canonical:origin+paths[id]})),canonical:url,
  category:{id:a.category,canonical:origin+'/luthier-hub/categories/'+a.category+'/'},
  tools:a.tools.map(id=>discovery.intents.flatMap(x=>x.tools||[]).find(x=>x.id===id)).filter(Boolean),component:existing?.component});
}
function collection(html){
 const marker=/<script type="application\/ld\+json">([^<]+)<\/script>/;
 const graph=JSON.parse(html.match(marker)[1]);
 const target=graph['@graph'].find(x=>x['@type']==='CollectionPage');
 const indexed=all.filter(a=>html.includes('href="'+paths[a.id]+'"'));
 target.hasPart=indexed.map(a=>({'@type':'Article',headline:a.title,url:a.canonical}));
 return html.replace(marker,()=>'<script type="application/ld+json">'+JSON.stringify(graph).replaceAll('<','\\u003c')+'</script>');
}
for(const [k,v] of Object.entries(categories))put(k,collection(v));
hub=collection(edit(edit(hub,'>22 guides</p>','>'+all.length+' guides</p>'),'All 31 guides','All '+all.length+' guides'));
knowledge.guides=all;
put('luthier-hub/knowledge.json',json(knowledge));
put('luthier-hub/discovery.json',json(discovery));
put('sitemap.xml',map);
put('luthier-hub/index.html',edit(hub,'Browse GRIMOIRE guides by topic</a>','Grimoire · '+all.length+' guides and learning paths</a> · <a href="/grimoire/#compare">Compare two circuits</a>'));
if(process.argv.includes('--record'))fs.writeFileSync(src+'paths.json',json(manifest));
else assert.deepEqual(manifest,JSON.parse(read(src+'paths.json')));
console.log(rev,Object.keys(manifest).length,'files,',all.length,'guides');
