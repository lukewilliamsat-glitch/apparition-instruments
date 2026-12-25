// Model/list are real shipped modules. Only read-side orchestration is selected from admin.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {dom,src,load,tick,section,deferred,byText,labelled} from './command-fixture-0445.mjs'
const categories={capacitors:'Capacitors',resistors:'Resistors',potentiometers:'Potentiometers'}
const examples=[['alpha',2,true],['beta',0,false],['alpha',0,true],['',3,false]].map(([manufacturer,stock,active],i)=>({
 id:'fixture-'+i,name:'Sample '+i,sku:'T-'+i,manufacturer,stock,stockUnit:'item',active,individually:true,inKits:i===0,
 kitPrice:20,salePrice:30,description:'Sample',category:'resistors',specs:{Resistance:(i+1)+' kΩ'}}))
const blocked=()=>{throw Error('No management operations')}
async function catalogue({observer=true,storage={getItem:blocked,setItem:blocked}}={}){
 const env=dom('index.html'),{document,$,Option}=env
 let io,photos=[],targets=[]
 // The authorised shell inserts the page description before createList.
 document.body.prepend(Object.assign(document.createElement('p'),{className:'admin-page-description'}))
 for(const [value,label] of Object.entries(categories))$('category-filter').add(new Option(label,value))
 const more=()=>{const element=document.createElement('details'),body=document.createElement('div')
  element.append(document.createElement('summary'),body);return {element,body}}
 const mod=await load('list.mjs',{...env,localStorage:storage,...(observer?{IntersectionObserver:class{
  constructor(callback){io=callback}observe(t){targets.push(t)}unobserve(){}disconnect(){}
 }}:{})},{'./model.mjs':src('model.mjs'),'./data.mjs':{categories,fieldLabels:{},priceInput:n=>String(n/100)},
  './actions.mjs':{actionMenu:more},'../collection/physical.mjs':{illustration:()=>null},
  './images.mjs':{imageSource:()=>null},'./catalogue-options.mjs':src('catalogue-options.mjs'),
  './physical-specs.mjs':{physicalRows:()=>[]},'./pot-specs.mjs':{potValues:()=>({})},
  './electrical-specs.mjs':{capacitorValues:()=>({}),bleedValues:()=>({})}})
 const draw=mod.createList({edit:blocked,review:blocked,toggle:blocked,stock:blocked,photo:async id=>{photos.push(id);return null}})
 const choose=(label,value)=>{const s=labelled(document,label);s.value=value;assert.equal(s.value,value);s.fire('change')}
 const search=q=>{$('search').value=q;$('search').fire('input')}
 const rows=()=>document.querySelectorAll('.cc-item').map(x=>x.dataset.id)
 return {...env,draw,choose,search,rows,photos,targets,io,mod}
}
test('COMMAND compatibility redirect and catalogue gate trace',()=>{
 assert.match(src('command/index.html'),/command-redirect.mjs/)
 let target
 vm.runInNewContext(src('command-redirect.mjs'),{URL,document:{baseURI:'https://fixture.invalid/admin/command/'},
  location:{href:'https://fixture.invalid/admin/command/?new=component',replace:s=>{target=s}}})
 assert.equal(target,'https://fixture.invalid/admin/?new=component')
 assert.match(src('index.html'),/admin-gate.mjs.*data-admin-entry=".\/admin.mjs/)
 assert.match(src('admin-gate.mjs'),/result.status==='authorized'\)await reveal/)
 assert.match(src('admin.mjs'),/from '.\/list.mjs\?/)
})
test('narrow catalogue uses two filter columns, labelled cells and stacked sort controls',()=>{
 const css=src('catalogue.css')
 for(const text of ['@container (max-width:640px)','repeat(2,minmax(0,1fr))','content:attr(data-label)','grid-column:span 3'])assert.ok(css.includes(text))
})
test('empty state, loaded metrics, normalisation and combined stock filters',async()=>{
 const c=await catalogue(),{$,draw,rows,search,choose,document}=c
 draw([],[]);assert.match($('empty').textContent,/No components yet/);assert.ok(document.querySelector('.admin-table-scroll').hidden)
 draw(examples,[]);assert.equal($('count').textContent,'4 of 4')
 choose('Category','resistors');choose('Physical stock','out');choose('Visibility','active');choose('Readiness','ready')
 search('3 kOhms ALPHA');assert.deepEqual(rows(),['fixture-2'])
 search('β');assert.equal(rows().length,0);assert.match($('empty').textContent,/No matching/)
 byText(document,'Clear filters').click();assert.equal(rows().length,4);assert.equal(document.activeElement,$('search'))
 choose('Readiness','review');assert.deepEqual(rows(),['fixture-3'])
})
test('no observer still shows rows and thumbnails without mass photo loads',async()=>{
 const c=await catalogue({observer:false});c.draw(examples,[])
 assert.equal(c.rows().length,4);assert.equal(c.document.querySelectorAll('.cc-thumb').length,4);assert.equal(c.photos.length,0)
})
test('queued observation of a removed row cannot launch an obsolete photo read',async()=>{
 const c=await catalogue();c.draw(examples,[]);const img=c.targets[0]
 c.search('no match');c.io([{isIntersecting:true,target:img}]);await tick();assert.deepEqual(c.photos,[])
 c.search('');const visible=c.targets.at(-1);c.io([{isIntersecting:true,target:visible}]);await tick()
 assert.deepEqual(c.photos,[visible.dataset.id])
})
test('vanished manufacturer stays explicit and yields zero until restored or cleared',async()=>{
 const c=await catalogue(),{$,draw,choose,rows,document}=c
 draw(examples,[]);choose('Manufacturer','legacy:alpha');assert.equal(rows().length,2)
 draw([examples[1]],[]);const maker=labelled(document,'Manufacturer')
 assert.equal(maker.value,'legacy:alpha');assert.match(maker.selectedOptions[0].textContent,/alpha.*unavailable/i)
 assert.equal($('count').textContent,'0 of 1');assert.equal(rows().length,0)
 draw([examples[1]],[]);assert.equal((maker.selectedOptions[0].textContent.match(/unavailable/gi)||[]).length,1)
 draw(examples,[]);assert.equal(rows().length,2);assert.equal(maker.selectedOptions[0].textContent,'alpha')
 draw([examples[1]],[]);byText(document,'Clear filters').click();assert.deepEqual(rows(),['fixture-1'])
})
test('expanded specifications survive redraw and inaccessible sort storage is nonfatal',async()=>{
 const c=await catalogue(),{draw,document,choose,search}=c;draw(examples,[]);choose('Category','resistors')
 const d=document.querySelector('.cc-item details');d.open=true;d.fire('toggle')
 assert.equal(d.querySelector('summary').getAttribute('aria-expanded'),'true')
 search(d.closest('tr').dataset.id);assert.ok(document.querySelector('.cc-item details').open)
 assert.match(document.querySelector('.cc-facts').textContent,/Resistance/);choose('Direction 1','-1')
 assert.match(document.querySelector('.cc-sort').textContent,/storage unavailable/i)
})
test('malformed saved sort preferences fall back and stock handoff encodes one component',async()=>{
 const c=await catalogue({storage:{getItem:()=>JSON.stringify({rules:[['stock',0]]})}})
 c.draw(examples,[]);assert.equal(labelled(c.document,'Direction 1').value,'1')
 assert.equal(c.mod.stockURL('mock&status=low'),'/admin/ironclad/?view=inventory&component=mock%26status%3Dlow')
})
function gate(){
 const env=dom('index.html'),{document,$}=env,requests=[],renders=[]
 const context=vm.createContext({...env,$:s=>document.querySelector(s),catalogue:true,view:'components',query:new URLSearchParams(),
  button:(text,fn)=>Object.assign(document.createElement('button'),{textContent:text,onclick:fn}),
  message:t=>{$('status').textContent=t},imageIndex:async()=>{},currentAdminOptionRepository:()=>({list:async()=>[]}),
  componentRepository:()=>({list:()=>{const d=deferred();requests.push(d);return d.promise}}),
  renderList:records=>renders.push(records.slice())})
 vm.runInContext(`let records=[],optionRows=[],repository,saving=false,loadSeq=0,closed=false,initialised=false,imageVersion=0,photos=new Map(),thumbs=new Map();
 `+section(src('admin.mjs'),"const retry=button('Retry loading'","function bindStock()")+';globalThis.api={start,refresh,retry}',context)
 return {...env,requests,renders,...context.api}
}
async function ready(){
 const g=gate(),job=g.start();g.requests[0].resolve(['base']);await job;return g
}
test('startup failure enables retry, repeated click starts only one recovery',async()=>{
 const g=gate(),job=g.start();assert.equal(g.$('main').getAttribute('aria-busy'),'true')
 g.requests[0].reject(Error('fixture'));await job;assert.equal(g.retry.hidden,false)
 g.retry.click();g.retry.click();assert.equal(g.requests.length,2);g.requests[1].resolve(['loaded']);await tick()
 assert.deepEqual(g.renders,[['loaded']]);assert.ok(g.retry.hidden);assert.equal(g.$('main').getAttribute('aria-busy'),null)
})
test('older refresh failure cannot show spurious retry after newer success',async()=>{
 const g=await ready(),a=g.refresh(),b=g.refresh()
 g.requests[2].resolve(['fresh']);await b;g.requests[1].reject(Error('stale'));await a
 assert.ok(g.retry.hidden);assert.equal(g.$('status').textContent,'');assert.deepEqual(g.renders,[['base'],['fresh']])
})
test('older success cannot hide retry after the current read failed',async()=>{
 const g=await ready(),a=g.refresh(),b=g.refresh()
 g.requests[2].reject(Error('failed'));await b;g.requests[1].resolve(['stale']);await a
 assert.equal(g.retry.hidden,false);assert.deepEqual(g.renders,[['base']])
})
test('recovery clears stale refresh warning without erasing unrelated status',async()=>{
 const g=await ready(),a=g.refresh();g.requests[1].reject(Error('fixture'));await a
 assert.match(g.$('status').textContent,/Refresh failed/)
 const b=g.refresh();g.requests[2].resolve(['fresh']);await b;assert.equal(g.$('status').textContent,'')
 g.$('status').textContent='Unrelated';const c=g.refresh();g.requests[3].resolve(['new']);await c
 assert.equal(g.$('status').textContent,'Unrelated')
})
for(const reject of [false,true])test('conceal prevents late '+(reject?'error':'render'),async()=>{
 const g=await ready(),a=g.refresh();g.document.fire('admin:conceal')
 if(reject)g.requests[1].reject(Error('late'));else g.requests[1].resolve(['late'])
 await a;assert.equal(g.renders.length,1);assert.ok(g.retry.hidden);assert.equal(g.$('status').textContent,'')
})
test('hidden catalogue does not request data',async()=>{
 const g=await ready();g.document.visibilityState='hidden';await g.refresh();assert.equal(g.requests.length,1)
})
