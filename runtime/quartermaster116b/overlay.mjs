import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(process.argv[2],'admin/quartermaster');
async function replace(file,pattern,value) {
 const path=resolve(root,file);
 const before=await readFile(path,'utf8');
 if([...before.matchAll(pattern)].length!==1)throw Error('QUARTERMASTER baseline changed in '+file);
 await writeFile(path,before.replace(pattern,value));
}
await replace('index.html',/data-admin-entry="\.\/entry\.mjs\?build=[^"]+"/g,
 'data-admin-entry="./history-entry.mjs?build=quartermaster116b"');
await replace('index.html',/workspace\.css\?build=[^"]+/g,'workspace.css?build=quartermaster116b');
await replace('workshop.mjs',/const rpc = \{/g,"const rpc = {\n  history: ['POST','quartermaster116b_history'],");
await replace('hq.mjs',/root.replaceChildren\(header,nav,status,main\);/g,
 "root.replaceChildren(header,nav,link('Historical packaging',base+'?section=historical'),status,main);");
await replace('entry.mjs',/\.\/hq\.mjs\?build=[^']+/g,'./hq.mjs?build=quartermaster116b');
await copyFile(fileURLToPath(new URL('./history-entry.mjs',import.meta.url)),resolve(root,'history-entry.mjs'));
const css=await readFile(resolve(root,'workspace.css'),'utf8');
await writeFile(resolve(root,'workspace.css'),css+'\n.qm-history-form,.qm-history-form label{display:grid;gap:.5rem}.qm-history-form{margin:1rem 0}.qm-history-order,.qm-history-material{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem;margin:.5rem 0}.qm-history-form [hidden]{display:none}\n');
await replace('../orders/profitability.mjs',/const source=row=>row\?\.state==='unknown'\?/g,
 "const source=row=>row?.source?.startsWith('QUARTERMASTER historical packaging ')?(row.state==='estimated'?'QUARTERMASTER · estimated historical packaging':'QUARTERMASTER · verified historical packaging'):row?.source?.startsWith('QUARTERMASTER historical postage ')?'QUARTERMASTER · verified historical postage':row?.state==='unknown'?");
await replace('../orders/financial-order.mjs',/\.\/profitability\.mjs\?build=[^']+/g,'./profitability.mjs?build=quartermaster116b');
await replace('../orders/app.mjs',/\.\/financial-order\.mjs\?build=[^']+/g,'./financial-order.mjs?build=quartermaster116b');
await replace('../orders/index.html',/data-admin-entry="\.\/app\.mjs\?build=[^"]+"/g,'data-admin-entry="./app.mjs?build=quartermaster116b"');
