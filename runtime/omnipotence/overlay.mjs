import fs from 'node:fs';
import assert from 'node:assert/strict';
function edit(path,...pairs){
 const file='static/'+path;
 let source=fs.readFileSync(file,'utf8');
 for(const [from,to] of pairs){const next=source.replace(from,to);assert.notEqual(source,next,path+' '+from);source=next;}
 fs.writeFileSync(file,source);
}
assert(!fs.existsSync('static/admin/bundles'));
fs.cpSync('runtime/omnipotence/bundles','static/admin/bundles',{recursive:true});
edit('admin/application.mjs',["['assemblies','Products & assemblies'", "['bundles','Bundles & multipacks','/admin/bundles/','Catalogue'],['assemblies','Products & assemblies'"],
 ["if(p.startsWith('/admin/marketplace/'))","if(p.startsWith('/admin/bundles/'))return 'bundles';$&"]);
edit('admin/admin.mjs',["editing=id;const item=",`form.querySelector('[data-pack-link]')?.remove();
 if(id){const a=document.createElement('a');a.dataset.packLink='';a.href='/admin/bundles/?component='+encodeURIComponent(id);a.textContent='Selling configurations · singles, pairs & bundles ↗';a.rel='noopener';a.target='_blank';form.prepend(a)}
 $&`]);
edit('admin/assembly-ui.mjs',["()=>open(a.id)","()=>a.category==='Bundle'&&/^[a-f0-9-]{36}$/.test(a.id)?location.assign('/admin/bundles/?edit='+a.id):open(a.id)"]);
edit('admin/index.html',[/\.\/admin\.mjs\?build=[\w-]+/,'./admin.mjs?build=omni1']);
edit('admin/marketplace/index.html',['./workspace.mjs?build=marketplace-sync-auth-1','./workspace.mjs?build=omni1']);
edit('admin/marketplace/workspace.mjs',["'Fixed assembly'","'Fixed assembly / bundle'"],['function financial(){',`$&
  content.append(group(button('Review historical refunds',()=>work(async()=>{
   const review=async (p_apply)=>{
    const token=await auth.accessToken({bounded:true});
    const response=await fetch(publicBackendConfig.url+'/rest/v1/rpc/nexus_refund_review',{method:'POST',headers:{Authorization:'Bearer '+token,apikey:publicBackendConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_apply}),signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Could not verify the refund records. Review again before retrying.');
    return response.json();
   };
   const rows=await review(false);
   if(!rows.length)return 'No eligible historical refund corrections.';
   const describe=list=>list.map(x=>x.reference+' · £'+(x.refundMinor/100).toFixed(2)).join(', ');
   if(!window.confirm('Record existing refunds locally? '+describe(rows)+'. No eBay payments or stock changes.'))return 'Cancelled.';
   const receipts=await review(true);return receipts.length?'Refund entries verified · '+describe(receipts):'No outstanding corrections.';
  }),busy)));
`]);
edit('commercial/packs.mjs',["let request;",`import {assertPurchaseAllowed,bindPurchaseControl} from '../operations/purchase-controls.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
let request;`],['mountPacks(root,items)','mountPacks(root,items,component=null)'],['for(const pack of packs){',`$&
   if(component && (pack.kind!=='bundle'||!pack.parts?.some(p=>p.componentId===component)))continue;`],
 ['const btn=el(',`if(pack.kind==='bundle'&&Number.isSafeInteger(pack.price))row.append(el('p','', (pack.upgradeOf?'Upgrade · ':'')+'£'+(pack.price/100).toFixed(2)+' · '+(pack.available>0?pack.available+' available':'Out of stock')));
    $&`],
 ['try{addPack(pack,base);',`try{assertPurchaseAllowed(window);addPack(pack,base);status.textContent='Added to basket.';`],
 ['row.append(btn,status);',"$&bindPurchaseControl(btn,{available:()=>pack.available==null||pack.available>0});"],
 ["'Bundles and compatible add-ons'","component?'Bundles & multipacks':'Bundles and compatible add-ons'"]);
edit('products/app.mjs',['detail(root,product,category,alternatives,money);',`$&
 if(product.id)void import('../commercial/packs.mjs?build=omni1').then(m=>m.mountPacks(root,[],product.id)).catch(()=>{});`]);
edit('basket/basket.mjs',['packs.mjs?build=coronation122b','packs.mjs?build=omni1']);
