import fs from 'node:fs';
function edit(p,fn){const s=fs.readFileSync(p,'utf8'),n=fn(s);if(n===s)throw Error('No change: '+p);fs.writeFileSync(p,n);}
function once(s,a,b){if(s.split(a).length!==2)throw Error('Unexpected baseline: '+a.slice(0,100));return s.replace(a,b);}
const token='fidelity-1';
edit('static/admin/delivery/delivery.mjs',s=>once(s,'operations-admin.mjs?build=gigapass-1','operations-admin.mjs?build=sentinel77a-c1'));
edit('static/admin/delivery/index.html',s=>s.replace('delivery.mjs?build=gigapass-1','delivery.mjs?build='+token).replace('admin-gate.mjs?build=nocturne89-nexus','admin-gate.mjs?build='+token));
edit('static/admin/admin-gate.mjs',s=>once(s,"providers.mjs?build=sentinel77a-c1","providers.mjs?build="+token));
edit('static/backend/providers.mjs',s=>once(s,"'rpc/overseer_delivery_admin_read','rpc/overseer_delivery_admin_write'","'rpc/overseer_delivery_admin_read','rpc/overseer_delivery_cost_intelligence','rpc/overseer_delivery_admin_write'"));
edit('static/admin/admin.mjs',s=>once(s,"chosen?(oldKey===chosen.option_key?old.manufacturer:chosen.label):","chosen?chosen.label:"));
edit('static/admin/index.html',s=>once(s,'data-admin-entry="./admin.mjs?v=115d"','data-admin-entry="./admin.mjs?build='+token+'"'));
edit('static/components/catalogue.mjs',s=>{
 s="import {createPublicOptionRepository} from '../backend/catalogue-options.mjs?build=sentinel77a-c1';\nimport {displayOption} from '../admin/catalogue-options.mjs?build=sentinel77a-c1';\n"+s;
 s=once(s,'storefrontProduct(p){','storefrontProduct(p,options=[]){');
 s=once(s,'return {...p,name:','const manufacturer=displayOption(options,\'manufacturer\',p.manufacturerKey,p.manufacturer);\n const specifications=p.productSpecifications?.length?p.productSpecifications:Object.entries({...manufacturer?{Manufacturer:manufacturer}:{},...p.specs}).map(([label,value])=>({label,value}));\n return {...p,manufacturer,name:');
 s=once(s,'displaySpecifications:p.productSpecifications?.length?p.productSpecifications:Object.entries({...p.manufacturer?{Manufacturer:p.manufacturer}:{},...p.specs}).map(([label,value])=>({label,value}))','displaySpecifications:specifications.map(row=>String(row.label).trim().toLowerCase()===\'manufacturer\'&&manufacturer?{...row,value:manufacturer}:row)');
 return once(s,'if(!loading)loading=repository.list().then(records=>{catalogue.splice(0,catalogue.length,...records.filter(p=>p.active&&p.individually).map(storefrontProduct));','if(!loading)loading=Promise.all([repository.list(),createPublicOptionRepository().list().catch(()=>[])]).then(([records,options])=>{catalogue.splice(0,catalogue.length,...records.filter(p=>p.active&&p.individually).map(p=>storefrontProduct(p,options)));');
});
edit('static/collection/design.mjs',s=>{
 const a=s.indexOf('// Display-only copy.'),b=s.indexOf('function frame(',a);if(a<0||b<0)throw Error('Title baseline changed');
 s=s.slice(0,a)+`// Catalogue content is authoritative; typography adapts to its length.
function heading(node,p){
 if(!node)return;
 node.textContent=p.productTitle?.trim()||p.name;
 const length=node.textContent.length;
 node.dataset.length=length>40?'long':length>23?'medium':'short';
}
// Deliberately restricted text formatting: construct DOM nodes, never HTML from catalogue inputs.
export function formatDescription(node,value){
 const doc=node.ownerDocument;
 const container=doc.createElement('div');container.className='product-description formatted-description';
 function inline(parent,text){
  const matcher=/\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|\\*([^*\\n]+)\\*|_([^_\\n]+)_/g;
  let start=0;
  for(const match of text.matchAll(matcher)){
   parent.append(doc.createTextNode(text.slice(start,match.index)));
   const part=doc.createElement(match[1]||match[2]?'strong':'em');part.textContent=match[1]||match[2]||match[3]||match[4];parent.append(part);start=match.index+match[0].length;
  }
  parent.append(doc.createTextNode(text.slice(start)));
 }
 let paragraph=null,list=null;
 for(const line of String(value??'').replace(/\\r\\n?/g,'\\n').split('\\n')){
  if(!line.trim()){paragraph=null;list=null;continue;}
  const bullet=line.match(/^\\s*([-+*]|\\d+\\.)\\s+(.+)$/),head=line.match(/^\\s*#{1,6}\\s+(.+)$/);
  if(bullet){
   paragraph=null;const tag=/\\d/.test(bullet[1])?'ol':'ul';if(list?.localName!==tag){list=doc.createElement(tag);container.append(list);}
   const li=doc.createElement('li');inline(li,bullet[2]);list.append(li);continue;
  }
  list=null;if(head){paragraph=null;const h=doc.createElement('h3');inline(h,head[1]);container.append(h);continue;}
  if(!paragraph){paragraph=doc.createElement('p');container.append(paragraph);}else paragraph.append(doc.createElement('br'));
  inline(paragraph,line);
 }
 node.replaceWith(container);return container;
}
`+s.slice(b);
 s=once(s," const alias=editorial.get(p.id.toLowerCase());\n if(alias)summary.prepend(alias[1]+'  ·  ');\n",'');
 return once(s," desc.querySelector('h2').textContent='Description';"," desc.querySelector('h2').textContent='Description';\n const description=desc.querySelector('.product-description');if(description)formatDescription(description,description.textContent);");
});
edit('static/collection/design.css',s=>s+`
/* FIDELITY: retain authored paragraph and list structure within the existing plate. */
#main.wc .formatted-description p{margin:0 0 .9em;white-space:normal}
#main.wc .formatted-description p:last-child{margin-bottom:0}
#main.wc .formatted-description strong{font-weight:700}
#main.wc .formatted-description em{font-style:italic}
#main.wc .formatted-description :is(ul,ol){margin:.35em 0 1em;padding-left:1.35em;list-style-position:outside;font:15px/1.65 Inter,Arial,sans-serif}
#main.wc .formatted-description ul{list-style-type:disc}
#main.wc .formatted-description ol{list-style-type:decimal}
#main.wc .formatted-description h3{font-weight:700;margin:1em 0 .55em}
`);
for(const p of ['static/products/app.mjs','static/components/components.mjs','static/components/cards.mjs','static/products/compare.mjs']){
 edit(p,s=>s.replace(/catalogue\.mjs\?build=afbac1358e782b588d222960eebb03f170a026bb/g,'catalogue.mjs?build='+token).replace('design.mjs?v=workshopD','design.mjs?build='+token).replace('cards.mjs?v=p11&build=afbac1358e782b588d222960eebb03f170a026bb','cards.mjs?build='+token).replace('compare.mjs?build=coronation122','compare.mjs?build='+token));
}
edit('static/storefront/entry.mjs',s=>s.replace('components.mjs?v=p11&build=workshopD','components.mjs?build='+token).replace('app.mjs?build=workshopD','app.mjs?build='+token));
for(const dir of ['static/components','static/products']){
 for(const p of [dir+'/index.html',...fs.readdirSync(dir,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>dir+'/'+x.name+'/index.html')]){
  if(!fs.existsSync(p))continue;
  edit(p,s=>s.replaceAll('design.css?v=workshopD','design.css?build='+token).replaceAll('storefront/entry.mjs?build=workshopD','storefront/entry.mjs?build='+token).replaceAll('products/app.mjs?build=workshopD','products/app.mjs?build='+token));
 }
}
