import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const read=p=>readFileSync(resolve(root,p),'utf8');
const write=(p,s)=>writeFileSync(resolve(root,p),s);
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,'Anchor: '+a);return s.replace(a,()=>b)};
const nexus='admin/orders/nexus.mjs';
let s=read(nexus);
s=once(s,"return {status:labels[row.kind]||'Unavailable',basis:row.orderBasisHash,evidence:row.evidenceVersion,", "return {status:labels[row.kind]||'Unavailable',basis:row.orderBasisHash,evidence:row.evidenceVersion,reason:row.reason??null,kind:row.kind,");
s=once(s,"summary:summary(row)","summary:{...summary(row),identityMismatch:changed}");
s=once(s,"s.status+(s.contribution==null?'':' · £'+(s.contribution/100).toFixed(2))","s.status+(s.contribution==null?'':' · £'+(s.contribution/100).toFixed(2))+(s.contribution==null&&Number.isSafeInteger(s.calculation?.cogsMinor)?' · Acquisition input £'+(s.calculation.cogsMinor/100).toFixed(2):'')");
s=once(s,'export function paintCell(','function paintOriginal(');
s+=String.raw