import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const [root,work]=process.argv.slice(2),src=await fs.readFile(root+'/tests/grandarchive115b/architect/contract.mjs','utf8'),old=await fs.readFile(root+'/tests/trinity115a/architect/contract.mjs','utf8');assert.equal(src.slice(src.indexOf('const pots=')),old.slice(old.indexOf('const pots=')),'electrical derivation unchanged');
const manifest=JSON.parse(await fs.readFile(work+'/grandarchive115b-inventory.json'));assert.equal(manifest.removed.length,13);assert.equal(manifest.reclamation.removedPayloadBytes,10680557);assert(!manifest.inventory['phantasm/index.html']);
const allowed=new Set(['index.html','sitemap.xml','admin/admin.mjs','admin/admin-gate.mjs','admin/application.mjs','admin/ironclad/app.mjs','architect113/contract.mjs','architect113/entry.mjs','architect113/viewer.bundle.mjs','les-paul-kits/index.html']);
for(const name of manifest.changed){if(name.endsWith('.html'))continue;assert(allowed.has(name),'unapproved script/data change '+name);}
assert(manifest.added.every(n=>n.startsWith('specimen-vault/')||n==='admin/specimen-vault/index.html'||n==='_redirects'));
assert(manifest.removed.every(n=>n.startsWith('phantasm/')));assert(manifest.reclamation.sharedLegacyPathsRetained.includes('phantasm/THREE-LICENSE.txt'));
assert(!Object.keys(manifest.inventory).some(n=>/sv-0(?:10|11|12|13|17)\.glb/.test(n)||/\.(step|stp)$/i.test(n)),'private assets absent from static deployment');
const sql=await fs.readFile(root+'/tests/grandarchive115b/vault.sql','utf8');assert(!/\b(?:update|delete\s+from|insert\s+into)\s+public\.(?:inventory|components|orders|payments)\b/i.test(sql));
assert(sql.includes("bucket_id='specimen-vault-private'"));assert(sql.includes("from public,anon,authenticated,service_role"));
console.log('PASS exact retirement inventory, private asset exclusion, shared asset preservation, unchanged electrical contract, bounded production changes and no stock/financial writes');
