// Parse the actual static main trees. This DOM double models the specific
// selectors and event handlers used in the Hub, with no layout or network.
import {makeDocument,Events} from './shop-dom-0145.mjs';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]),base='https://fixture.invalid';
const parse=`
import json,sys,pathlib
from html.parser import HTMLParser
class Main(HTMLParser):
 def __init__(self,s):
  super().__init__();self.stack=[];self.nodes=[];self.feed(s)
 def handle_starttag(self,tag,attrs):
  if not self.stack and tag!='main':return
  self.nodes.append([self.stack[-1][0] if self.stack else -1,tag,dict(attrs)])
  if tag not in 'input br img hr area meta link wbr source embed param track col'.split():self.stack.append((len(self.nodes)-1,tag))
 def handle_endtag(self,tag):
  if self.stack and self.stack[-1][1]==tag:self.stack.pop()
 def handle_data(self,s):
  if self.stack and s.strip():self.nodes.append([self.stack[-1][0],'#text',s])
root=pathlib.Path(sys.argv[1])
print(json.dumps({'/'+p.parent.relative_to(root).as_posix()+'/':Main(p.read_text()).nodes for p in (root/'luthier-hub').rglob('index.html')}))
`;
export const pages=JSON.parse(execFileSync('python3',['-c',parse,root],{maxBuffer:20e6}));
export function read(p){
 const file=resolve(root,'.'+p);assert.ok(file.startsWith(root+sep));
 return readFileSync(file,'utf8');
}
function inflate(doc,tree){
 doc.body.replaceChildren();const nodes=[],el=doc.createElement('div');
 const proto=Object.getPrototypeOf(el);
 if(!proto.extended){
  const old=proto.matches;
  proto.matches=function(sel){
   return sel.split(',').some(s=>{
    s=s.trim();
    if(s==='[hidden]')return this.hidden;
    if(s.includes(' '))return old.call(this,s);
    if(s.includes('[')){
     const tag=s.split('[')[0];if(tag&&this.localName!==tag)return false;
     if(s.endsWith(':checked')&&!this.checked)return false;
     return [...s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([,k,v])=>v===undefined?this.getAttribute(k)!==null:this.getAttribute(k)===v);
    }
    return old.call(this,s);
   });
  };
  Object.defineProperties(proto,{
   href:{get(){return new URL(this.attrs.href||'',this.ownerDocument.location).href},set(v){this.attrs.href=String(v)}},
   hash:{get(){return new URL(this.href).hash}},
   options:{get(){return this.children}},
   extended:{value:true}
  });
 }
 for(const [i,tag,attrs] of tree){
  const n=tag==='#text'?doc.createTextNode(attrs):doc.createElement(tag);
  nodes.push(n);(i<0?doc.body:nodes[i]).append(n);
  if(tag==='#text')continue;
  n.tagName=tag.toUpperCase();
  for(const [k,raw] of Object.entries(attrs)){
   const v=raw??'';n.setAttribute(k,v);
   if(k.startsWith('data-'))n.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;
   if(k==='class')n.className=v;
   if(['type','value','name'].includes(k))n[k]=v;
   if(['hidden','checked','disabled','selected'].includes(k))n[k]=true;
  }
  n.defaultValue=n.value;
 }
 const groups=new Map();
 for(const radio of doc.querySelectorAll('input').filter(el=>el.type==='radio')){
  if(radio.checked)groups.set(radio.name,radio);
  Object.defineProperty(radio,'checked',{
   get(){return groups.get(radio.name)===radio},
   set(value){if(value)groups.set(radio.name,radio);else if(this.checked)groups.delete(radio.name)}
  });
 }
 for(const s of doc.querySelectorAll('select'))s.value=(s.options.find(o=>o.selected)||s.options[0])?.value||'';
}
export function fixture(url='/luthier-hub/',opts={}){
 const location=new URL(url,base),view=new Events(),media=Object.assign(new Events(),{matches:!!opts.reduced});
 view.matchMedia=q=>q.includes('reduced')?media:{matches:!!opts.narrow};
 const doc=makeDocument('<main class="fixture"></main>',location,view);
 doc.documentElement=doc;inflate(doc,pages[location.pathname]);
 const frames=[],imports=[],pending=[],observers=[];
 const storage={writes:0,raw:null,getItem(){return this.raw},setItem(k,s){this.raw=s;this.writes++}};
 const history={state:{prior:true},replaceState(value,_,url){this.state=value;location.href=String(url)}};
 function Option(text,value){const n=doc.createElement('option');n.value=value;n.textContent=text;return n}
 class Observer{
  constructor(fn){this.fn=fn}
  observe(target){observers.push(this);this.target=target}
  disconnect(){this.target=null}
 }
 const context=vm.createContext({URL,URLSearchParams,structuredClone,Option,location,localStorage:storage,history,
  matchMedia:view.matchMedia,MutationObserver:Observer,addEventListener:view.addEventListener.bind(view),
  requestAnimationFrame:fn=>frames.push(fn),window:view,...(opts.headless?{}:{document:doc})});
 const cache=new Map();
 function get(spec,ref){
  const url=new URL(spec,ref?.identifier||base),p=url.pathname;
  assert.equal(url.origin,base);if(cache.has(url.href))return cache.get(url.href);
  assert.ok(/^\/(grimoire|luthier-hub|wiring-generator|electronics|les-paul-kits|circuit-forge|visual\/velocity\/signal-67)\/|^\/deployment.mjs$|^\/wiring-kits\/(?:kit-data|kit-seed|kit-requirements).mjs$|^\/admin\/(pot-specs|electrical-specs).mjs$/.test(p),p);
  // Replace bootstrapping repositories before evaluation. Only the local static
  // kit defaults are needed. No catalogue reads, customer context or live config.
  let code=p==='/wiring-kits/kit-data.mjs'?
   "export {lesPaul} from './kit-seed.mjs';export const formatKitPrice=null,upgradeLabel=null,resolveKitComponent=null;":
   read(p);
  if(p==='/visual/velocity/signal-67/core.mjs'){
   const k=code.indexOf('var yn=');assert.ok(k>0&&k<500);code='var Le=Object.freeze({});'+code.slice(k);
   assert.ok(code.includes('var ir=await rr(),T='));
   code=code.replace('var ir=await rr(),T=',"import {kitDefinitions as ir} from '/wiring-kits/kit-seed.mjs';var T=");
  }
  const mod=new vm.SourceTextModule(code,{context,identifier:url.href,initializeImportMeta:m=>m.url=url.href,
   importModuleDynamically:(spec,ref)=>{
    const path=new URL(spec,ref.identifier).pathname;imports.push(path);
    const promise=opts.fail===path?Promise.reject(Error('simulated unavailable module')):load(spec,ref);
    pending.push(promise);return promise;
   }});
  cache.set(url.href,mod);return mod;
 }
 async function load(spec,ref){
  const mod=get(spec,ref);if(mod.status==='unlinked')await mod.link(get);
  if(mod.status==='linked')await mod.evaluate({timeout:2500});return mod;
 }
 async function settle(){
  for(const observer of observers)if(observer.target)observer.fn();
  while(frames.length)frames.shift()();
  await Promise.allSettled(pending);await new Promise(r=>setImmediate(r));
 }
 async function boot(){
  for(const [,file] of read(location.pathname+'index.html').matchAll(/<script type="module" src="([^"]+)"/g)){
   const entry=new URL(file,location);
   if(/^\/(grimoire|luthier-hub)\//.test(entry.pathname))await load(entry.href);
  }
  doc.fire('DOMContentLoaded');view.fire('DOMContentLoaded');await settle();
 }
 const go=async hash=>{location.hash=hash;view.fire('hashchange');await settle()};
 const id=name=>doc.getElementById(name);
 return {doc,id,view,location,media,storage,history,imports,load,boot,settle,go,context};
}
export function click(n,options={}){
 const event={type:'click',target:n,button:0,preventDefault(){this.prevented=true},...options};
 n.dispatchEvent(event);return event;
}
