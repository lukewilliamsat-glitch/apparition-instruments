import fs from 'node:fs';
const token='completion-1';
function edit(path,fn){const p='static/'+path,s=fs.readFileSync(p,'utf8'),n=fn(s);if(n===s)throw Error('No change: '+p);fs.writeFileSync(p,n)}
function once(s,a,b){if(s.split(a).length!==2)throw Error('Unexpected baseline: '+a.slice(0,110));return s.replace(a,b)}
// Native first paint on all collection routes. Hide legacy controls before modules load.
for(const dir of ['components','products']){
 for(const p of [dir+'/index.html',...fs.readdirSync('static/'+dir,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>dir+'/'+x.name+'/index.html')]){
  if(!fs.existsSync('static/'+p))continue;
  edit(p,s=>{
   s=once(s,'design.css?build=integrity-1','design.css?build='+token);
   s=s.replaceAll('storefront/entry.mjs?build=fidelity-1','storefront/entry.mjs?build='+token).replaceAll('products/app.mjs?build=fidelity-1','products/app.mjs?build='+token).replaceAll('catalogue.mjs?build=fidelity-1','catalogue.mjs?build='+token);
   if(dir==='components'){
    const heading=({'components/potentiometers/index.html':'Potentiometers','components/capacitors/index.html':'Capacitors','components/treble-bleeds/index.html':'Treble Bleeds'})[p]||'Components';
    const first='<div class="wc-pending collection-pending" role="status"><div><small>GUITAR ELECTRONICS</small><h1>'+heading+'</h1><p>Checking current price and availability…</p><noscript>Enable JavaScript to browse current components.</noscript></div><div class="wc-mount" aria-hidden="true"></div></div>';
    s=once(s,'<main id="main" class="page-main components-main">',first+'<main hidden id="main" class="page-main components-main">');
    s=once(s,'</head>','<link rel="modulepreload" href="/components/catalogue.mjs?build='+token+'"><link rel="modulepreload" href="/components/components.mjs?build='+token+'"></head>');
   }
   return s;
  });
 }
}
edit('storefront/entry.mjs',s=>s.replaceAll('build=fidelity-1','build='+token));
edit('collection/design.css',s=>s+'\n/* COMPLETION: the permanent Workshop palette is visible before script execution. */\n.collection-pending{min-height:clamp(380px,60vh,620px);color:#24231f;background:#f2ece1}\n.collection-pending :is(h1,p,small){color:#24231f}\nbody:has(.collection-pending) #main:not([hidden]):not(.wc){background:#f2ece1;color:#24231f}\nbody:has(.collection-pending) #main:not([hidden]):not(.wc) :is(h1,p){color:#24231f}\n');
edit('backend/catalogue-options.mjs',s=>{
 s=once(s,"'?select='+optionColumns+'&order=","'?select='+optionColumns+',short_label&order=");
 s=once(s,'active,sort_order&order=','active,sort_order,short_label&order=');
 s=once(s,'async rename(set,key,label){','async rename(set,key,label,shortLabel){');
 s=once(s,"return save('PATCH',query(set,key),{label:label.trim()});","const body={label:label.trim()};if(shortLabel!==undefined){if(set!=='manufacturer'||typeof shortLabel!=='string'||shortLabel.trim().length>40)throw Error('Enter a short manufacturer name of up to 40 characters.');body.short_label=shortLabel.trim()||null;}return save('PATCH',query(set,key),body);");
 return s;
});
edit('admin/admin-gate.mjs',s=>once(s,'backend/catalogue-options.mjs?build=sentinel77a-c1','backend/catalogue-options.mjs?build='+token));
edit('admin/catalogue-settings/index.html',s=>once(once(s,'admin-gate.mjs?build=nocturne89-nexus','admin-gate.mjs?build='+token),'settings.mjs?build=integrity-1','settings.mjs?build='+token));
edit('admin/catalogue-settings/settings.mjs',s=>{
 s=once(s,'backend/catalogue-options.mjs?build=sentinel77a-c1','backend/catalogue-options.mjs?build='+token);
 s=once(s,'Component counts below do not include Kit Definitions. Deletion checks both before removing an unused manufacturer.','Short display names are used only in compact illustrations. Full names remain authoritative. Component counts exclude Kit Definitions; deletion checks both.');
 s=once(s,'label.append(input);\n  const countCell','label.append(input);let shortInput;if(set===\'manufacturer\'){const shortLabel=node(\'label\',\'Short display name\');shortInput=node(\'input\');shortInput.value=option.short_label||\'\';shortInput.maxLength=40;shortInput.placeholder=\'Optional\';shortInput.setAttribute(\'aria-label\',\'Short display name for \'+option.option_key);shortLabel.append(shortInput);label.append(shortLabel);}\n  const countCell');
 s=once(s,"rename=node('button','Save label')","rename=node('button',set==='manufacturer'?'Save names':'Save label')");
 s=once(s,"repo.rename(set,option.option_key,input.value),'Label saved.'","repo.rename(set,option.option_key,input.value,shortInput?.value),'Label saved.'");
 return s;
});
// The basket/kit snapshot imports the general repository from collection pages.
// Those non-visual consumers need metadata only; the kit configurator keeps its own images.
edit('admin/component-repository.mjs',s=>once(s,"doc?.getElementById('component-status')||doc?.getElementById('kit-options')","doc?.getElementById('kit-options')"));
// Use the existing public metadata projection, not a 13MB embedded image catalogue.
edit('components/catalogue.mjs',s=>{
 s=s.replace('backend/catalogue-options.mjs?build=sentinel77a-c1','backend/catalogue-options.mjs?build='+token);
 s="import {readPublicRows,technicalColumns} from '../backend/public-read.mjs?build=sentinel77a-c1';\nimport {publicBackendConfig} from '../backend/public-config.mjs?build=sentinel77a-c1';\nimport {componentFromRow} from '../backend/component-data.mjs?build=sentinel77a-c1';\n"+s;
 s=once(s,'import {displayOption}','import {displayOption,findOption,matchOption}');
 s=once(s,"const manufacturer=displayOption(options,'manufacturer',p.manufacturerKey,p.manufacturer);","const manufacturer=displayOption(options,'manufacturer',p.manufacturerKey,p.manufacturer);\n const option=findOption(options,'manufacturer',p.manufacturerKey)||matchOption(options,'manufacturer',p.manufacturer);\n const manufacturerShort=option?.short_label?.trim()||manufacturer;");
 s=once(s,'return {...p,manufacturer,name:','return {...p,manufacturer,manufacturerShort,name:');
 s=once(s,'export let catalogue=[];','export let catalogue=[];\nexport let catalogueOptions=[];\nfunction routeRepository(){\n if(typeof document!==\'undefined\'&&(document.querySelector(\'#component-status,#product-status\')||/^\\/(components|products)\\//.test(location.pathname)))return {async list(){const rows=await readPublicRows({config:publicBackendConfig},\'catalogue_delivery_v2\',\'?select=\'+technicalColumns+\',image_identity&individually=eq.true\',\'Public catalogue metadata\');return rows.map(row=>{if(!Number.isSafeInteger(row.stock)||row.stock<0)throw Error(\'Invalid catalogue stock\');return {...componentFromRow({...row,active:true},{quantity:row.stock}),hasImage:!!row.image_identity};});}};\n return storefrontComponentRepository();\n}');
 s=once(s,'repository=storefrontComponentRepository()','repository=routeRepository()');
 s=once(s,'catalogue.splice(0,catalogue.length,','catalogueOptions.splice(0,catalogueOptions.length,...options);catalogue.splice(0,catalogue.length,');
 return s;
});
edit('components/components.mjs',s=>s.replaceAll('build=fidelity-1','build='+token).replace('await refreshCatalogue();renderComponentCards(catalogue);','renderComponentCards(catalogue);'));
edit('components/cards.mjs',s=>once(s,'catalogue.mjs?build=fidelity-1','catalogue.mjs?build='+token));
edit('products/compare.mjs',s=>once(s,'catalogue.mjs?build=fidelity-1','catalogue.mjs?build='+token));
edit('products/app.mjs',s=>s.replaceAll('build=fidelity-1','build='+token).replace('catalogue,refreshCatalogue,money','catalogue,catalogueOptions,refreshCatalogue,money').replace('load=()=>catalogue.length?catalogue:refreshCatalogue(),loadOptions=()=>createPublicOptionRepository().list()','load=()=>catalogue,loadOptions=()=>catalogueOptions'));
edit('collection/design.mjs',s=>{
 s="import {createPublicComponentRepository} from '../backend/component-data.mjs?build=sentinel77a-c1';\nimport {imageSource} from '../admin/images.mjs?build=sentinel77a-c1';\n"+s;
 s=once(s,"if(t)mark('text',{x,y,'font-size':size,'text-anchor':'middle',fill:'currentColor'},t);","if(t){const attrs={x,y,'font-size':size,'text-anchor':'middle',fill:'currentColor'};if(String(t).length*size*.67>126){attrs.textLength=126;attrs.lengthAdjust='spacingAndGlyphs';}return mark('text',attrs,t);}");
 s=once(s,'[p.manufacturer,s.Series]','[p.manufacturerShort||p.manufacturer,s.Series]');
 s=once(s,'if(!rows.length)return;',"if(!rows.length){main.classList.add('wc');const intro=el('div','intro');intro.append(el('div','rule','Guitar electronics'),el('h1','','Components'),el('p','','No individual components are currently available.'));main.replaceChildren(intro);return;}");
 s=once(s,'Number(!!b.p.image)-Number(!!a.p.image)','Number(!!(b.p.hasImage||b.p.image))-Number(!!(a.p.hasImage||a.p.image))');
 s=once(s,"x.p.specs?.Series==='715P'&&x.p.image","x.p.specs?.Series==='715P'&&(x.p.hasImage||x.p.image)");
 s=once(s,"'Fig. 01',first.manufacturer","'Fig. 01',first.manufacturerShort||first.manufacturer");
 s=once(s," main.append(band);finish(main);"," main.append(band);finish(main);\n // Existing photos are retrieved only as their cards approach the viewport. The\n // actual technical illustration remains visible until a valid photo loads.\n if('IntersectionObserver' in window){const photos=createPublicComponentRepository(),byCard=new Map(rows.map(r=>[r.card,r.p])),observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const card=entry.target,p=byCard.get(card);observer.unobserve(card);const host=card.querySelector('.component-detail-image');if(!p?.hasImage||!host||host.querySelector('img'))continue;void photos.imageFor(p.id).then(value=>{const source=imageSource(value);if(!source)return;const img=el('img','component-image');img.alt=p.name;img.loading='eager';img.decoding='async';img.addEventListener('load',()=>{host.replaceChildren(img);frame(host,img);},{once:true});img.src=source;}).catch(()=>{});}}, {rootMargin:'100px'});for(const {p,card} of rows)if(p.hasImage)observer.observe(card);}");
 return s;
});
