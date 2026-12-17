import fs from 'node:fs';
const token='integrity-1';
function edit(p,fn){let s=fs.readFileSync('static/'+p,'utf8'),n=fn(s);if(s===n)throw Error('No change '+p);fs.writeFileSync('static/'+p,n)}
function once(s,a,b){if(s.split(a).length!==2)throw Error('Unexpected baseline: '+a.slice(0,100));return s.replace(a,b)}
edit('admin/assembly-ui.mjs',s=>{
 s=once(s,"'./assembly-repository.mjs'","'./assembly-repository.mjs?build=sentinel77a-c1'");
 s=once(s,"else{kitDraft.permittedComponentIds=kitDraft.permittedComponentIds.filter(id=>id!==component.id);for(const role of Object.keys(kitRoles))if(kitDraft.defaults.componentIds[role]===component.id)kitDraft.defaults.componentIds[role]=null;}","else{kitDraft.permittedComponentIds=kitDraft.permittedComponentIds.filter(id=>id!==component.id);for(const role of Object.keys(kitRoles))if(kitDraft.defaults.componentIds[role]===component.id)kitDraft.defaults.componentIds[role]=null;for(const resolver of kitDraft.componentResolvers)for(const mapping of resolver.mappings)if(mapping.componentId===component.id)mapping.componentId=null;}");
 // Removing a disabled and unmapped value is an explicit edit, not a silent cascade.
 s=once(s,"values.append(label);}const defaultLabel=","values.append(label);if(!value.enabled&&group.defaultValue!==value.key&&!kitDraft.componentResolvers.some(r=>r.mappings.some(m=>m.selection[group.key]===value.key&&m.componentId))){const remove=el('button','Remove unused '+value.label);remove.type='button';remove.addEventListener('click',()=>{group.values=group.values.filter(v=>v.key!==value.key);for(const r of kitDraft.componentResolvers)r.mappings=r.mappings.filter(m=>m.selection[group.key]!==value.key);renderBuilderOptions();renderVariantMappings();renderReferenceStatus();});values.append(remove);}}const defaultLabel=");
 s=once(s,"await assemblyRepository().save({name:","const saved=await assemblyRepository().save({name:");
 s=once(s,"editing);$('#assembly-dialog').close();refresh();","editing);if(!saved||saved.id!==editing)throw new Error('Assembly save could not be verified. Reload before retrying.');$('#assembly-dialog').close();refresh();");
 return s;
});
edit('admin/admin.mjs',s=>once(s,'assembly-ui.mjs?v=115c','assembly-ui.mjs?build='+token));
edit('admin/index.html',s=>once(s,'admin.mjs?build=fidelity-1','admin.mjs?build='+token));
edit('admin/catalogue-settings/settings.mjs',s=>once(s,"else li.append(node('p','Review this Kit Definition in its existing management workflow. No automatic reassignment or deletion is performed.'));","else if(item.kind==='Kit Definition'){const link=node('a','Edit kit definition');link.href=deploymentPath('/admin/?view=assemblies');li.append(link,node('p','Remove the disabled, unmapped builder option, save the assembly, then retry deletion.'))}else li.append(node('p','Review this dependency before deleting.'));"));
edit('admin/catalogue-settings/index.html',s=>once(s,'settings.mjs?build=sentinel77a-c1','settings.mjs?build='+token));
edit('collection/design.css',s=>s+'\n/* INTEGRITY — authored text on the existing parchment surface. */\n#main.wc .formatted-description,#main.wc .formatted-description :is(p,strong,em,li,ul,ol,h3){color:#24231f!important}\n');
edit('admin/delivery/delivery.css',s=>s+'\n/* INTEGRITY — scope ink to the light checkout preview, never the dark COMMAND editor. */\n#delivery-workbench .checkout-preview,#delivery-workbench .checkout-preview :is(label,span,strong,p,small,h3,input:not([type=radio])){color:#302619!important}\n');
edit('admin/delivery/index.html',s=>once(s,'delivery.css?build=gigapass-1','delivery.css?build='+token));
for(const dir of ['components','products']){
 for(const p of [dir+'/index.html',...fs.readdirSync('static/'+dir,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>dir+'/'+x.name+'/index.html')]){
 if(fs.existsSync('static/'+p))edit(p,s=>once(s,'design.css?build=fidelity-1','design.css?build='+token));
 }
}
