import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(process.argv[3]);mkdirSync(root,{recursive:true});cpSync(resolve(process.argv[2]),root,{recursive:true});
const p=resolve(root,'handler.mjs');let s=readFileSync(p,'utf8');
function once(a,b){if(s.split(a).length!==2)throw Error('D4 exact source anchor mismatch');s=s.replace(a,()=>b);}
once("import {readBilling} from './billing-diagnostic.mjs';","import {readBilling} from './billing-diagnostic.mjs';\nimport {withAttribution} from './d4-normalize.mjs';");
once("transactions.map(financeEvidence).filter(Boolean)","transactions.map(raw=>withAttribution(raw,financeEvidence(raw))).filter(Boolean)");
writeFileSync(p,s);cpSync(new URL('./normalize.mjs',import.meta.url),resolve(root,'d4-normalize.mjs'));
