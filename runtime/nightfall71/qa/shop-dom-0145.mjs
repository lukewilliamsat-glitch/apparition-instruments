// Small synthetic DOM for the catalogue modules. No rendering or browser APIs.
// Only the markup and selectors needed by these tests are modelled.
export class Events {
  handlers=new Map();
  addEventListener(type,fn,options={}){
    if(!this.handlers.has(type))this.handlers.set(type,new Map());
    this.handlers.get(type).set(fn,options);
  }
  removeEventListener(type,fn){this.handlers.get(type)?.delete(fn)}
  dispatchEvent(event){
    this['on'+event.type]?.(event);
    for(const [fn,opts] of this.handlers.get(event.type)||[]){
      if(opts.once)this.removeEventListener(event.type,fn);
      fn.call(this,event);
    }
  }
  fire(type){this.dispatchEvent({type,target:this,preventDefault(){}})}
}
class Node extends Events {
  childNodes=[];attrs={};dataset={};style={setProperty(){}};
  id='';className='';value='';parentElement=null;hidden=false;disabled=false;selectedIndex=0;
  constructor(doc,tag){super();this.ownerDocument=doc;this.localName=tag}
  get children(){return this.childNodes.filter(x=>x.localName!=='#text')}
  get childElementCount(){return this.children.length}
  get firstChild(){return this.childNodes[0]}
  get nextElementSibling(){let a=this.parentElement?.children||[];return a[a.indexOf(this)+1]}
  get isConnected(){return this.localName==='#document'||!!this.parentElement?.isConnected}
  get textContent(){return this.localName==='#text'?this.text:this.childNodes.map(c=>c.textContent).join('')}
  set textContent(v){if(this.localName==='#text')this.text=String(v);else this.replaceChildren(...(v==null||v===''?[]:[String(v)]))}
  set innerHTML(html){
    this.replaceChildren();
    // Static intro and illustration templates only.
    if(html.includes('<svg')){
      const svg=this.ownerDocument.createElement('svg');svg.append(this.ownerDocument.createElement('path'));this.append(svg);
    }else if(html.includes('<h1>Components</h1>')){
      const div=this.ownerDocument.createElement('div');
      for(const tag of ['div','h1','em','p'])div.append(this.ownerDocument.createElement(tag));
      div.children[0].className="rule";this.append(div);
    }else throw Error('Unexpected HTML template');
  }
  get classList(){
    const names=()=>this.className.split(/\s+/).filter(Boolean);
    const toggle=(n,v)=>{const s=new Set(names());if(v)s.add(n);else s.delete(n);this.className=[...s].join(' ')};
    return {add:n=>toggle(n,true),remove:n=>toggle(n,false),toggle,contains:n=>names().includes(n)};
  }
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='id')this.id=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  removeAttribute(k){delete this.attrs[k]}
  set src(v){this.attrs.src=v}
  get src(){return new URL(this.attrs.src,this.ownerDocument.location).href}
  get pathname(){return new URL(this.href,this.ownerDocument.location).pathname}
  insert(at,items){
    for(let item of items){
      if(typeof item==='string')item=this.ownerDocument.createTextNode(item);
      item.remove();this.childNodes.splice(at++,0,item);item.parentElement=this;
    }
  }
  add(item){this.append(item)}
  append(...xs){this.insert(this.childNodes.length,xs)}
  prepend(...xs){this.insert(0,xs)}
  before(...xs){this.parentElement?.insert(this.parentElement.childNodes.indexOf(this),xs)}
  after(...xs){this.parentElement?.insert(this.parentElement.childNodes.indexOf(this)+1,xs)}
  remove(){if(this.parentElement){const a=this.parentElement.childNodes;a.splice(a.indexOf(this),1);this.parentElement=null}}
  replaceChildren(...xs){for(const c of this.childNodes)c.parentElement=null;this.childNodes=[];this.append(...xs)}
  replaceWith(...xs){this.before(...xs);this.remove()}
  contains(x){return !!x&&(x===this||this.contains(x.parentElement))}
  matches(selector){
    return selector.split(',').some(s=>{
      s=s.trim();
      if(s.startsWith(':scope > '))s=s.slice(9);
      if(s.includes(' ')){
        let i=s.lastIndexOf(' ');return this.matches(s.slice(i+1))&&this.parentElement?.closest(s.slice(0,i));
      }
      if(s.includes(':not('))return this.matches(s.split(':')[0])&&!this.matches(s.split('(')[1].slice(0,-1));
      if(s.startsWith('#'))return this.id===s.slice(1);
      if(s==='[data-cat]')return !!this.dataset.cat;
      if(s==='input:checked')return this.localName==='input'&&this.checked;
      if(s==='button[aria-pressed]')return this.localName==='button'&&this.getAttribute('aria-pressed')!==null;
      if(s==='[data-add]')return !!this.dataset.add;
      if(s==='[data-category-filter]')return !!this.dataset.categoryFilter;
      if(s.includes('['))return s===this.selector;
      const [tag,cls]=s.split('.');
      return (!tag||tag===this.localName)&&(!cls||this.classList.contains(cls));
    });
  }
  closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null}
  querySelectorAll(s){
    const found=[];
    for(const c of this.children){if(c.matches(s))found.push(c);if(!s.startsWith(':scope > '))found.push(...c.querySelectorAll(s))}
    return found;
  }
  querySelector(s){return this.querySelectorAll(s)[0]||null}
  get valueAsNumber(){return this.value===''?NaN:Number(this.value)}
  reportValidity(){return this.value===''?!this.required:Number.isInteger(this.valueAsNumber)&&this.valueAsNumber>=Number(this.min)&&this.valueAsNumber<=Number(this.max)}
  stepUp(){this.value=String(Math.min(+this.max,+this.value+1))}
  stepDown(){this.value=String(Math.max(+this.min,+this.value-1))}
  focus(){this.ownerDocument.activeElement=this}
  scrollIntoView(){this.scrolled=this.isConnected&&!this.closest('main')?.hidden}
  click(){
    if(this.disabled)return;
    if(this.type==='checkbox'){this.checked=!this.checked;this.fire('change')}
    this.fire('click');
  }
}
export function makeDocument(markup,location,view){
  const doc=new Node(null,'#document');doc.ownerDocument=doc;
  doc.location=location;doc.defaultView=view;
  doc.createElement=tag=>new Node(doc,tag);doc.createElementNS=(_,tag)=>doc.createElement(tag);
  doc.createTextNode=value=>Object.assign(doc.createElement('#text'),{textContent:value});
  doc.getElementById=id=>doc.querySelector('#'+id);
  const add=(parent,tag,props={})=>{const n=Object.assign(doc.createElement(tag),props);parent.append(n);return n};
  doc.head=add(doc,'head');doc.body=add(doc,'body');doc.activeElement=doc.body;
  for(const selector of ['meta[name="description"]','link[rel="canonical"]'])add(doc.head,selector.split('[')[0],{selector});
  doc.body.dataset.unity=markup.match(/data-unity="([^"]+)"/)?.[1];
  const body=markup.match(/<main[^>]*>[\s\S]*?<\/main>/)[0];
  const main=add(doc.body,'main',{className:body.match(/class="([^"]+)"/)[1],hidden:true,id:'main'});
  const id=body.match(/data-component-id="([^"]+)"/)?.[1];if(id)main.setAttribute('data-component-id',id);
  for(const [,key] of body.matchAll(/id="(component-status|product-status|product-detail|filter-brand|filter-type|filter-shaft|pot-count)"/g))
    add(main,key.startsWith('filter')?'select':key==='product-detail'?'div':'p',{id:key,hidden:key==='product-detail',value:'all'});
  for(const [,key] of body.matchAll(/data-category-filter="([^"]+)"/g))add(main,'a',{dataset:{categoryFilter:key}});
  for(const [,key] of body.matchAll(/class="component-section" id="([^"]+)"/g))
    add(add(main,'section',{className:'component-section',id:key}),'div',{className:'component-grid'});
  return doc;
}
