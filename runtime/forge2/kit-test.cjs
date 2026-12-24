// Run from the release root. Browser requests are served entirely in memory.
// The shipped catalogue seeds exercise the production read adapters and resolver.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = path.resolve('static');
const origin = 'https://forge.test';
const local = name => import(pathToFileURL(path.join(root, name)).href);

async function setup(context, {stock = {}, store = 'OPEN'} = {}) {
  const {publicBackendConfig} = await local('backend/public-config.mjs');
  const {lesPaulKitAssembly: kit} = await local('admin/assemblies.mjs');
  const {initialComponents} = await local('admin/data.mjs');
  const d = kit.kitDefinition;
  const components = initialComponents().filter(c=>c.active).map(c=>({
    id:c.id, name:c.name, sku:c.sku, category:c.category, manufacturer:c.manufacturer,
    description:c.description, specs:c.specs, stock:stock[c.id] ?? 20,
    individually:c.individually, in_kits:c.inKits, sale_price:c.salePrice, kit_price:c.kitPrice,
    kit_price_quantity:c.kitPriceQuantity, product_content:{productTitle:c.productTitle,
      shortDescription:c.shortDescription, productSpecifications:c.productSpecifications,
      technicalSpecs:c.technicalSpecs, physicalSpecs:c.physicalSpecs}
  }));
  const rows = {
    catalogue_wiring_kits:[{id:kit.id, name:kit.name, category:kit.category, sku:kit.sku,
      slug:d.family, defaults:d.defaults, base_price:d.basePrice, builder_enabled:true,
      show_on_wiring_kits:true, builder_options:d.builderOptions, component_resolvers:d.componentResolvers}],
    kit_permitted_components:d.permittedComponentIds.map(component_id=>({assembly_id:kit.id, component_id})),
    catalogue_options:[], catalogue_components:components, catalogue_delivery_v2:components,
  };
  const operations = {
    get_site_operations:{store:{state:store,desired_state:store},server_time:new Date().toISOString()},
    public_news:[], public_commercial_destinations:{version:2,destinations:[]}, specimen115b_public:{assignments:[]}
  };
  const errors = [];
  await context.route('**/*', async route=>{
    const r = route.request(), u = new URL(r.url()), method = r.method();
    if (u.origin === origin && method === 'GET') {
      const file = path.resolve(root, '.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));
      if (file.startsWith(root+path.sep) && fs.statSync(file,{throwIfNoEntry:false})?.isFile())
        return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined});
    }
    if (u.origin === 'https://fonts.googleapis.com' && method === 'GET' && r.resourceType()==='stylesheet')
      return route.fulfill({contentType:'text/css',body:'/* offline */'});
    if (u.origin === publicBackendConfig.url) {
      const headers = {'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'GET, OPTIONS, POST',
        'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info'};
      if (method==='OPTIONS') return route.fulfill({status:204,headers});
      const table = u.pathname.slice('/rest/v1/'.length), rpc = u.pathname.slice('/rest/v1/rpc/'.length);
      if (method==='GET' && u.pathname.startsWith('/rest/v1/') && Object.hasOwn(rows,table))
        return route.fulfill({headers,json:rows[table]});
      if (method==='POST' && u.pathname.startsWith('/rest/v1/rpc/') && Object.hasOwn(operations,rpc))
        return route.fulfill({headers,json:operations[rpc]});
    }
    errors.push('Blocked '+method+' '+u.origin+u.pathname);
    return route.abort();
  });
  return errors;
}
module.exports = {setup, origin};
