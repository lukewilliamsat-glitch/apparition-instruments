// Execute shipped read-side functions only. No management forms submitted.
// Repository is an allow-list of synthetic reads. No real shell, network or writes.
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {dom,src,tick,section,deferred,byText,labelled} from './command-fixture-0445.mjs'
const app=src('ironclad/app.mjs')
const part=(a,b)=>section(app,a,b)
const code=[
 part('const categoryOptions=', 'import {adjustmentPayload'),
 part('const names=', 'const int='),
 part('const qtyText=', 'export function mountArmoury'),
 part(' const location=root.', 'function receiptRef('),
 part('function drawNav()', 'function linkTo('),
 part(' const message=(value,error=', ' async function write('),
 part(' function form(title,',' async function acquisitionReview('),
 'const renderers={',part(' async inventory(signal,p){',' async suppliers(signal,p){'),
 part(' async stocktakes(signal,p){',' async costs(signal,p){'),'};',
 'globalThis.api={area,status,nav,refresh,go,dispose(){ended=true;request?.abort()}}'
].join('\n')
const rows=n=>Array.from({length:n},(_,i)=>({name:'Mock '+i,sku:'FIX-'+i,stock_unit:'item',component_id:'sample-'+i,
 physical:i,available:i,incoming:0,reserved:0,allocated:0,quality_held:0}))
const supplier={id:'mock',name:'Mock supplier'}
async function mount({query='?view=inventory',stock=[[]],suppliers=[[supplier]],deny=false,wait=false}={}){
 const env=dom('ironclad/index.html',query),root=env.$('armoury'),reads=[],changes=[],unexpected=[]
 const history={state:{fixture:true},replaceState(state,_,url){
  if(deny)throw Error('History unavailable')
  changes.push({state,url:String(url)});env.location.href=url.href
 }}
 env.window.history=history
 const repository={async read(key,p,signal){
  reads.push({key,p:{...p},signal})
  if(key==='inventory')return await stock.shift()
  if(key==='suppliers')return await suppliers.shift()??[]
  if(key==='stocktakes')return []
  unexpected.push(key);throw Error('Unexpected read')
 }}
 const context=vm.createContext({...env,root,repository,URL,URLSearchParams,AbortController,
  categories:{capacitors:'Capacitors',resistors:'Resistors'},unenrolledIds:()=>[],gapCount:()=>0,
  acquisitionCoverage:()=>({state:'empty',label:'Empty'})})
 vm.runInContext(code,context)
 const initial=context.api.refresh();if(!wait)await initial
 const {area}=context.api
 return {...env,...context.api,initial,reads,changes,history,root,inventory:()=>reads.filter(x=>x.key==='inventory'),
  field:s=>labelled(area,s),submit:()=>area.querySelector('form').fire('submit'),
  safe:()=>{assert.deepEqual(unexpected,[]);assert.ok(reads.every(r=>!('action' in r.p)))}}
}
test('stock entry uses the admin gate and existing read table has narrow scroll affordances',()=>{
 assert.match(src('ironclad/index.html'),/admin-gate.mjs.*data-admin-entry=".\/entry.mjs/)
 assert.match(src('ironclad/entry.mjs'),/mountArmoury.*app.mjs/);assert.match(src('ironclad/entry.mjs'),/admin:conceal/)
 const css=src('ironclad/armoury.css')
 for(const token of ['@media(max-width:600px)','minmax(min(100%,11rem),1fr)','max-width:100%;overflow:auto','min-width:0'])assert.ok(css.includes(token))
})
test('component deep link remains visibly scoped even at zero results',async()=>{
 const c=await mount({query:'?view=inventory&component=sample-1'})
 assert.equal(c.inventory()[0].p.componentId,'sample-1')
 assert.match(c.area.textContent,/No matching/);assert.match(c.area.textContent,/one component/i)
 assert.ok(byText(c.area,'Clear filters'));c.safe()
})
test('applying stock filters keeps component scope until explicitly cleared',async()=>{
 const c=await mount({query:'?view=inventory&component=sample-1',stock:[[],[],[]]})
 c.field('Category').value='resistors';c.submit();await tick()
 assert.deepEqual(c.inventory()[1].p,{componentId:'sample-1',category:'resistors',limit:25,offset:0})
 byText(c.area,'Clear filters').click();await tick()
 assert.deepEqual(c.inventory()[2].p,{limit:25,offset:0});assert.ok(!byText(c.area,'Clear filters'));c.safe()
})
test('low stock URL, status, manufacturer-independent category, supplier, measured and query round trip',async()=>{
 const c=await mount({query:'?view=inventory&status=low',stock:[[],rows(1)],suppliers:[[supplier],[supplier]]})
 assert.equal(c.field('Stock status').value,'low')
 c.field('Category').value='capacitors';c.field('Supplier').value='mock'
 c.field('Measured only').checked=true;c.field('Search components').value='Fixture';c.submit();await tick()
 assert.deepEqual(c.inventory()[1].p,{q:'Fixture',category:'capacitors',status:'low',supplierId:'mock',measured:true,offset:0,limit:25})
 assert.equal(c.field('Supplier').value,'mock');assert.equal(c.field('Category').value,'capacitors')
 assert.ok(c.field('Measured only').checked);assert.equal(c.area.querySelector('.table-wrap').tabIndex,0)
 assert.equal(c.area.querySelector('.table-wrap').getAttribute('role'),'region')
 assert.doesNotMatch(c.changes[0].url,/Fixture|mock/);c.safe()
})
test('lost supplier option stays selected, disclosed and removable',async()=>{
 const c=await mount({stock:[[],[],[],[]],suppliers:[[supplier],[],[supplier],[]]})
 c.field('Supplier').value='mock';c.submit();await tick()
 assert.equal(c.field('Supplier').value,'mock');assert.match(c.field('Supplier').selectedOptions[0].textContent,/unavailable/i)
 c.submit();await tick();assert.equal(c.inventory()[2].p.supplierId,'mock')
 assert.equal(c.field('Supplier').selectedOptions[0].textContent,'Mock supplier')
 byText(c.area,'Clear filters').click();await tick();assert.equal(c.inventory()[3].p.supplierId,undefined);c.safe()
})
test('stale next click cannot skip 25 records and previous returns to page one',async()=>{
 const c=await mount({stock:[rows(25),rows(1),[]]}),next=byText(c.area,'Next page')
 next.click();next.click();await tick()
 assert.deepEqual(c.inventory().map(r=>r.p.offset),[0,25]);assert.match(c.area.textContent,/Page 2/)
 byText(c.area,'Previous page').click();await tick();assert.equal(c.inventory()[2].p.offset,0);c.safe()
})
test('changing filter after paging starts at zero and keeps browser history state',async()=>{
 const c=await mount({stock:[rows(25),[],[]]})
 byText(c.area,'Next page').click();await tick()
 c.field('Stock status').value='out';c.submit();await tick()
 assert.deepEqual(c.inventory()[2].p,{status:'out',limit:25,offset:0});assert.deepEqual(c.changes[0].state,{fixture:true});c.safe()
})
test('history denied still applies inventory filters locally',async()=>{
 const c=await mount({deny:true,stock:[[],[]]})
 c.field('Stock status').value='incoming';c.submit();await tick()
 assert.equal(c.inventory().length,2);assert.equal(c.inventory()[1].p.status,'incoming')
 assert.equal(c.field('Stock status').value,'incoming');c.safe()
})
test('late stock response cannot replace a newer page',async()=>{
 const d=deferred(),c=await mount({stock:[d.promise,rows(1)],wait:true})
 assert.match(c.area.textContent,/Loading/);await c.go('inventory',{status:'out'})
 assert.ok(c.inventory()[0].signal.aborted);d.resolve([]);await c.initial
 assert.equal(c.field('Stock status').value,'out');assert.match(c.area.textContent,/Mock 0/);c.safe()
})
test('stock read failure retains parameters and detached retry cannot trigger extra reads',async()=>{
 const d=deferred(),c=await mount({stock:[d.promise,[],[]],wait:true,query:'?view=inventory&status=low'})
 d.reject(Error('fixture'));await c.initial;assert.match(c.area.textContent,/unavailable/)
 const retry=byText(c.area,'Try again');retry.click();retry.click();await tick()
 assert.equal(c.inventory().length,2);assert.deepEqual(c.inventory()[1].p,c.inventory()[0].p)
 assert.equal(c.field('Stock status').value,'low');c.safe()
})
test('disposing while a read is pending cancels publication',async()=>{
 const d=deferred(),c=await mount({stock:[d.promise],wait:true})
 c.dispose();d.resolve(rows(1));await c.initial;assert.ok(c.inventory()[0].signal.aborted);assert.doesNotMatch(c.area.textContent,/Mock 0/);c.safe()
})
test('stocktake dropdown and input prefill are read only in this test',async()=>{
 const c=await mount({query:'?view=stocktakes&component=sample-1'})
 assert.equal(c.field('Component IDs (comma separated)').value,'sample-1')
 assert.deepEqual(c.field('Or category').options.map(x=>x.value),['','capacitors','resistors'])
 assert.deepEqual(c.reads.map(x=>x.key),['stocktakes']);c.safe()
})
test('existing component link survives refinement, but clearing removes the link scope',async()=>{
 const c=await mount({query:'?view=inventory&component=sample-1',stock:[[],[],[]]})
 c.field('Search components').value='Fixture';c.submit();await tick()
 const next=new URL(c.changes[0].url)
 assert.equal(next.searchParams.get('component'),'sample-1');assert.ok(!next.href.includes('Fixture'))
 byText(c.area,'Clear filters').click();await tick()
 assert.ok(!new URL(c.changes[1].url).searchParams.has('component'));c.safe()
})
test('no new component identifier is written to history on in-memory navigation',async()=>{
 const c=await mount({stock:[[],[]]})
 await c.go('inventory',{componentId:'sample-1'})
 assert.equal(c.inventory()[1].p.componentId,'sample-1');assert.ok(!c.changes[0].url.includes('sample-1'));c.safe()
})
test('a queued submit from the old filter form is ignored',async()=>{
 const c=await mount({stock:[[],[],[]]}),f=c.area.querySelector('form')
 f.fire('submit');f.fire('submit');await tick();assert.equal(c.inventory().length,2);c.safe()
})
