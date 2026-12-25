// Build a small synthetic DOM from shipped markup. No layout, sign-in or network.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {Events,makeDocument} from './shop-dom-0145.mjs'
export const src=file=>readFileSync(resolve(process.argv[2],'admin',file),'utf8')
export const tick=()=>new Promise(r=>setImmediate(r))
export function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
export function section(code,start,end){
 const i=code.indexOf(start),j=code.indexOf(end,i+start.length)
 assert.ok(i>=0&&j>i,'Missing source boundaries around '+start);return code.slice(i,j)
}
const cache=new Map()
function layout(file){
 if(!cache.has(file))cache.set(file,JSON.parse(execFileSync('python3',['-c',`
import json,sys
from html.parser import HTMLParser
rows=[]
class Parser(HTMLParser):
 def handle_starttag(self,t,a):
  rows.append([t,dict(a)])
 def handle_endtag(self,t):
  rows.append(['/'+t,{}])
Parser().feed(sys.stdin.read())
print(json.dumps(rows))
`],{input:src(file)})))
 return cache.get(file)
}
export function dom(file,query=''){
 const window=new Events(),location=new URL('https://fixture.invalid/admin/'+file+query)
 const document=makeDocument('<main class="fixture"></main>',location,window)
 document.body.replaceChildren()
 const create=document.createElement
 document.createElement=tag=>{
  const e=create(tag)
  if(tag==='tr')Object.defineProperty(e,'cells',{get:()=>e.children})
  if(tag==='form')Object.defineProperty(e,'elements',{get:()=>e.querySelectorAll('input,select,button,textarea')})
  if(tag==='select'){
   let selected
   Object.defineProperties(e,{
    options:{get:()=>e.children},selectedOptions:{get:()=>e.children.filter(x=>x===selected)},
    value:{get:()=>e.contains(selected)?selected.value:'',set:v=>{selected=e.children.find(x=>x.value===String(v))}},
    selectedIndex:{get:()=>e.children.indexOf(selected),set:n=>{selected=e.children[n]}}
   })
   e.append=(...a)=>{e.insert(e.childNodes.length,a);if(!e.contains(selected))selected=e.children[0]}
   e.replaceChildren=(...a)=>{for(const c of e.childNodes)c.parentElement=null;e.childNodes=[];e.append(...a)}
  }
  if(tag==='dialog'){
   e.showModal=()=>{e.open=true}
   e.close=v=>{e.returnValue=v;e.open=false;e.fire('close')}
  }
  return e
 }
 let parent=document.body,inside=false
 for(const [t,attrs] of layout(file)){
  if(t==='body'){inside=true;continue}
  if(!inside)continue
  if(t==='/body')break
  if(t.startsWith('/')){if(parent.localName===t.slice(1))parent=parent.parentElement;continue}
  const e=document.createElement(t)
  for(const [k,v] of Object.entries(attrs)){
   e.setAttribute(k,v??'')
   if(k==='class')e.className=v
   if(['type','value','name','role'].includes(k))e[k]=v
   if(['disabled','hidden','required'].includes(k))e[k]=true
  }
  parent.append(e)
  if(!['input','br','hr','source','img','link','meta','wbr'].includes(t))parent=e
 }
 function Option(text,value){return Object.assign(document.createElement('option'),{textContent:text,value:String(value)})}
 const $=id=>document.getElementById(id)
 return {document,window,Option,location,$,addEventListener:window.addEventListener.bind(window),Node:document.constructor}
}
export const byText=(root,text)=>root.querySelectorAll('button').find(x=>x.textContent===text)
export const labelled=(root,label)=>root.querySelectorAll('input,select,button').find(x=>x.getAttribute('aria-label')===label)
export async function load(file,globals,modules){
 const context=vm.createContext(globals),cache=new Map()
 function build(key,value){
  if(!cache.has(key))cache.set(key,typeof value==='string'?new vm.SourceTextModule(value,{context,identifier:key}):
    new vm.SyntheticModule(Object.keys(value),function(){for(const [k,v] of Object.entries(value))this.setExport(k,v)},{context,identifier:key}))
  return cache.get(key)
 }
 const root=build(file,src(file))
 await root.link(spec=>{
  const key=spec.split('?')[0]
  assert(Object.hasOwn(modules,key),'Unexpected import '+key);return build(key,modules[key])
 })
 await root.evaluate()
 return root.namespace
}
