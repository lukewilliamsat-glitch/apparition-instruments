// Node 24 --experimental-vm-modules. Parse and link. Never evaluate project code.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';

const root=resolve(process.argv[2]);
const input=JSON.parse(readFileSync(0,'utf8'));
const origin='https://offline.invalid';
function read(path){
  const file=resolve(root,'.'+decodeURIComponent(path));
  if(!file.startsWith(root+sep))throw Error('Outside staged site');
  return readFileSync(file,'utf8');
}
const result={imports:{},checked:0,linked:0,errors:[]};
if(input.files){
  for(const file of input.files){
    try{
      const src=read(file);
      if(file.endsWith('.mjs'))result.imports[file]=new vm.SourceTextModule(src,{identifier:file}).dependencySpecifiers;
      else new vm.Script(src,{filename:file});
      result.checked++;
    }catch(e){result.errors.push(file+' '+e.message)}
  }
  for(const [file,src] of input.inline){
    try{new vm.Script(src,{filename:file});result.checked++}
    catch(e){result.errors.push(file+' '+e.message)}
  }
}
for(const {entries,scopes} of input.groups||[]){
  const cache=new Map();
  function get(id){
    if(!cache.has(id)){
      const url=new URL(id);
      if(url.origin!==origin)throw Error('Non-local module');
      cache.set(id,new vm.SourceTextModule(read(url.pathname),{identifier:id}));
    }
    return cache.get(id);
  }
  function link(spec,ref){
    if(!/^\.{0,2}\//.test(spec))throw Error('Unexpected specifier '+spec);
    const url=new URL(spec,ref.identifier);
    for(const [scope,overrides] of Object.entries(scopes)){
      if(ref.identifier.startsWith(origin+scope)&&overrides[url.pathname+url.search])
        return get(origin+overrides[url.pathname+url.search]);
    }
    return get(url.href);
  }
  for(const entry of entries){
    try{
      const m=get(origin+entry);
      if(m.status==='unlinked')await m.link(link);
      if(m.status!=='linked')throw Error('Link state '+m.status);
    }catch(e){result.errors.push(entry+' '+e.message)}
  }
  result.linked+=Array.from(cache.values()).filter(m=>m.status==='linked').length;
}
process.stdout.write(JSON.stringify(result));
