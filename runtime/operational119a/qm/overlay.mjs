import {copyFile,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2],'admin/quartermaster');
for(const name of ['history-entry.mjs','workshop.mjs'])await copyFile(new URL(name,import.meta.url),resolve(dir,name));
const index=resolve(dir,'index.html');
const html=await readFile(index,'utf8');
if(!html.includes('history-entry.mjs?build=quartermaster116b'))throw Error('Unexpected Quartermaster entry point');
await writeFile(index,html.replace('history-entry.mjs?build=quartermaster116b','history-entry.mjs?build=operational119a'));
