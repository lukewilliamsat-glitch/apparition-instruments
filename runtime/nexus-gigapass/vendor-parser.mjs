// Build a self-contained ESM parser from the exact reviewed npm packages.
// No build scripts, npm dependency resolution, dynamic code execution or runtime downloads.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [sx,xc,out]=process.argv.slice(2).map(x=>resolve(x));
const sha=s=>createHash('sha256').update(s).digest('hex');
const names={
 'xmlchars/xml/1.0/ed5':resolve(xc,'xml/1.0/ed5.js'),
 'xmlchars/xml/1.1/ed2':resolve(xc,'xml/1.1/ed2.js'),
 'xmlchars/xmlns/1.0/ed3':resolve(xc,'xmlns/1.0/ed3.js'),
 saxes:resolve(sx,'saxes.js')
};
const license=dir=>{for(const n of ['LICENSE','LICENSE.txt','LICENSE.md']){try{return readFileSync(resolve(dir,n),'utf8')}catch{}}throw Error('Upstream licence unavailable');};
const sections=['// Generated from verified saxes 6.0.0 and xmlchars 2.2.0 tarballs; do not edit.\n'];
for(const [name,dir] of [['saxes',sx],['xmlchars',xc]])sections.push('// Upstream licence: '+name+'\n'+license(dir).split('\n').map(s=>'// '+s).join('\n')+'\n');
const moduleNames=Object.keys(names),internal=new Map(moduleNames.map((n,i)=>[n,'module_'+i])),manifest={};
for(const n of moduleNames){
 let s=readFileSync(names[n],'utf8');manifest[n]=sha(s);
 s=s.replace(/^\/\/# sourceMappingURL=.*$/gm,'');
 const dependencies=[...s.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m=>m[1]);
 for(const d of dependencies)assert(internal.has(d)&&moduleNames.indexOf(d)<moduleNames.indexOf(n),'Unexpected upstream dependency '+d);
 s=s.replace(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,(_,d)=>internal.get(d));
 assert(!/\brequire\s*\(/.test(s),'Unresolved dynamic require');
 assert(!/\b(?:process|__dirname|__filename|module\.require)\b/.test(s.replace(/\/\/.*$/gm,'')),'Unexpected host dependency');
 sections.push('const '+internal.get(n)+'=(()=>{\n const module={exports:{}};const exports=module.exports;\n'+s+'\nreturn module.exports;\n})();\n');
}
sections.push('export const SaxesParser='+internal.get('saxes')+'.SaxesParser;\n');
const bundle=sections.join('\n');
writeFileSync(out,bundle);
console.log('VENDOR_MANIFEST '+JSON.stringify({sources:manifest,bundleSha256:sha(bundle),bytes:Buffer.byteLength(bundle)}));
const base64=Buffer.from(bundle).toString('base64');
for(let i=0;i<base64.length;i+=2400)console.log('VENDOR_CHUNK '+(i/2400)+' '+base64.slice(i,i+2400));
