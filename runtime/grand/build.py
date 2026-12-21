"""Build the private admin changes over the digest-pinned IRONCLAD V tree."""
from pathlib import Path
from hashlib import sha256
src=Path(__file__).parent
admin=Path('static/admin')
def read(file):return (admin/file).read_text()
def write(file,data): (admin/file).write_text(data)
def local(file):return (src/file).read_text()
def once(text,a,b):
    if text.count(a)!=1:raise ValueError(a)
    return text.replace(a,b)
def block(text,a,b,data):
    i=text.index(a)
    j=text.index(b,i+len(a))
    return text[:i]+data+text[j:]
def stamp(section,previous):
    files=['index.html','entry.mjs']+(['repository.mjs'] if section=='herald' else [])
    version=section.replace('ironclad','ledger')+'-'+sha256(''.join(read(section+'/'+f) for f in files+(['app.mjs'] if section=='ironclad' else ['model.mjs'])).encode()).hexdigest()[:16]
    for f in files:
        path=section+'/'+f
        assert previous in read(path)
        write(path,read(path).replace(previous,version))
for file in ['overview.mjs','queue.mjs','operations.mjs']:write(file,local(file))
for file in ['scope.mjs','financial.mjs']:write('omniscience/'+file,local(file))
write('panels.css',read('panels.css')+'\n'+local('queue.css'))
write('overview/index.html',read('overview/index.html').replace('eternity1','grand1').replace('panels.css?v=1','panels.css?v=grand1'))
# Share the exact classification and pagination logic already used in stock health.
p='ironclad/app.mjs'
a=read(p)
shared=a[a.index('const whole='):a.index('function unusedSource')]
write('ironclad/stock-read.mjs',shared+'export {whole,keyOk,collectPages,classifyStock,costSnapshot};\n')
a=once(a,shared,"import {whole,keyOk,collectPages,classifyStock,costSnapshot} from './stock-read.mjs?build=grand1';\n")
a=once(a," const head=el('header',null,'top')",""" if(view==='purchases'&&params.get('q')?.trim())filter={q:params.get('q').trim().slice(0,80)};
 if(view==='manufacturing'&&params.get('output'))filter={output:params.get('output').slice(0,160)};
 const head=el('header',null,'top')""")
a=once(a,' const part=id=>components.find(c=>c.id===id);',""" const part=id=>components.find(c=>c.id===id);
 if(p.output&&part(p.output)?.category!=='treble-bleeds'){
  box.append(el('p','This product is unavailable. Check the recipe and open manufacturing again.'),button('All recipes',()=>go('manufacturing')));
  return [box];
 }""")
a=once(a,"recipe.append(el('p','RECIPE '+r.version+'  /  '+max+' CAN BE MADE','kicker'),","""recipe.append(el('p','RECIPE '+r.version+'  /  '+part(id).available+' FINISHED AVAILABLE','kicker'),
   el('p','Loose parts for up to '+max+' new units before waste. Check earlier builds first if these parts may already have been used.'),""")
a=once(a,"linkTo('Open marketplace reviews · '+market,'/admin/marketplace/')","linkTo('Open marketplace reviews · '+market,'/admin/marketplace/#requires-attention')")
write('ironclad/trace.mjs',local('trace.mjs'))
a="import {buildTrace} from './trace.mjs?build=grand1';\n"+a
a=once(a,"  const number=(label,value=0)=>field",local('trace-panel.mjs')+"  const number=(label,value=0)=>field")
write(p,a)
stamp('ironclad','ledger-0f807f73dcfe9191')
p='omniscience/commercial-summary.mjs'
a=once(read(p),"['WEBSITE','EBAY','DIRECT']","['WEBSITE','EBAY','DIRECT','OTHER']")
a=once(a,"if(items.length===1&&integer(r.contribution)&&r.kind==='complete')","if(items.length===1&&r.advertisingEvidence?.calculationPolicy==='hold')g.unresolved++;\n   else if(items.length===1&&integer(r.contribution)&&r.kind==='complete')")
write(p,a)
p='omniscience/scope.mjs'
write(p,read(p).replace('eternity1','grand1'))
p='omniscience/watchtower-repository.mjs'
a=once(read(p),"import {commercialSummary,periodRows} from './commercial-summary.mjs?build=eternity1';","""import {commercialSummary} from './commercial-summary.mjs?build=grand1';
import {scope,reconcile,inspectCosts} from './scope.mjs?build=grand1';""")
a=once(a,'    return data;',"""    const view=scope(data.records,range);
    return {...data,view};""")
a=once(a,'if(!r||r.currency!==row.currency||r.total!==row.total)',"""if(!r||r.currency!==row.currency||r.total!==row.total||r.refund!==row.refund||r.day!==row.day||
    r.channel!==row.channel||r.reference!==row.reference)""")
a=once(a,'r.archived?\'archived\':r.kind',"r.archived?'archived':r.advertisingEvidence?.calculationPolicy==='hold'?'review':r.kind")
a=once(a,'contribution:r.classifiedTest||r.archived?null:r.contribution??r.partial',"""contribution:r.classifiedTest||r.archived||r.advertisingEvidence?.calculationPolicy==='hold'?null:
     ['estimated','complete'].includes(r.kind)?r.contribution:r.kind==='partial'?r.partial:null""")
a=once(a,"state:'loaded',groups:live.groups","state:'loaded',scope:reconcile(live.view,value.report,live.groups),groups:live.groups")
a=once(a,'return {...original,orders,aggregate,period:',"""return {...original,orders,aggregate,
  inspect:async(row,signal)=>inspectCosts(row,await rpc('command63_financial_nexus',{p_order_ids:[row.id]},signal)),
  period:""")
a=block(a,'const rows=periodRows(data.records,range);','},exceptions:signal=>','return {rows:data.view.rows,scope:data.view,complete:true};')
write(p,a)
p='omniscience/entry.mjs'
a="import {commercialPanel} from './financial.mjs?build=grand1';\n"+read(p).replace('eternity1','grand1')
a=once(a," presets.addEventListener('change'", """ const query=new URLSearchParams(d.location?.search||'');
 if(query.has('from')||query.has('to')){
  try{
   const range=validateRange(query.get('from'),query.get('to'));
   if(range.to>londonDay())throw Error();
   presets.value='custom';from.value=range.from;to.value=range.to;
  }catch{work.append(e('p','Those dates are unavailable. Showing this month instead.'));}
 }
 presets.addEventListener('change'""")
a=once(a,'let reading=null,selected=null','let ledgerOpen=null,reading=null,selected=null')
a=once(a,'  if(state.complete){',"""  if(state.aggregate?.currentEvidence?.scope)data.append(commercialPanel(state.aggregate.currentEvidence.scope,{e,table,money,range:state.range,inspect:repository.inspect,signal:stop.signal}));
  if(state.complete){""")
a=once(a,'   data.append(financialDashboard',"""   const ledger=e('details');
   ledger.append(e('summary','All saved payments and expenses · includes tests and archived orders'));
   ledger.open=ledgerOpen??!state.aggregate?.currentEvidence?.scope;
   ledger.ontoggle=()=>{if(ledger.isConnected)ledgerOpen=ledger.open;};
   data.append(ledger);
   ledger.append(financialDashboard""")
a=once(a," const range=previousPeriod(state.range);"," const range=previousPeriod(state.range);ledgerOpen=true;")
a=once(a,"'Current commercial evidence · classified tests excluded'","'Commercial costs and products'")
a=block(a,'Saved reporting above includes','Partial contribution excludes','Current evidence excludes classified tests and archived orders. Saved records stay unchanged. ')
a=once(a,'Profit is attributed only','Contribution is attributed only')
a=once(a,"'Complete-period totals verified for '","'Saved ledger loaded for '")

a=once(a,"r.currentEvidence?.acquisitionEstimated?'estimated':'recorded evidence'","r.currentEvidence?.excluded?r.currentEvidence.kind:r.currentEvidence?.acquisitionEstimated?'estimated':'current evidence'")
a=once(a,"(kind==='test excluded'?'Test excluded':kind==='review'","(kind==='test excluded'?'Test excluded':kind==='archived'?'Archived':kind==='review'")
write(p,a)
write('omniscience/index.html',read('omniscience/index.html').replace('eternity1','grand1').replace('workspace.css"','workspace.css?v=grand1"'))
write('omniscience/workspace.css',read('omniscience/workspace.css')+"""
.omniscience .gc-commercial article{border-left:3px solid #d1ad70;padding:4px 14px;margin:15px 0;background:#d1ad7008}
.omniscience .gc-commercial strong{font:600 1.4rem Georgia,serif;color:#ffdfa3}
.omniscience .gc-commercial :is(h3,p){margin:6px 0}
.omniscience .gc-commercial details{padding:10px;margin:.5rem 0}
.omniscience .gc-commercial summary{color:#f6d49b}
.omniscience .gc-commercial .scroll{max-height:24rem}
.omniscience .gc-commercial th{position:sticky;top:0;background:#191714}
@media(max-width:820px){
 .omniscience .gc-commercial :is(table,tbody,tr){display:block;width:auto;min-width:0}
 .omniscience .gc-commercial :is(thead,caption){position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 .omniscience .gc-commercial tbody tr{border-top:1px solid #796348;padding:10px 0}
 .omniscience .gc-commercial tbody tr td{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:.35rem;min-width:0;padding:6px 0;overflow-wrap:anywhere;border:0}
 .omniscience .gc-commercial td::before{content:attr(data-field);color:#d9c39e;font-size:.8rem}
 .omniscience .gc-commercial td p{margin:.3rem 0}
 .omniscience .gc-commercial .scroll{max-height:65vh}
}
""")
p='herald/model.mjs'
a="import {scope} from '../omniscience/scope.mjs?build=grand1';\n"+read(p).replace("commercialSummary,periodRows} from '../omniscience/commercial-summary.mjs'","commercialSummary} from '../omniscience/commercial-summary.mjs?build=grand1'")
a=once(a,'&&periodRows(payload.records,r)','')
a=once(a,' const all=payload.records.filter',""" const view=scope(payload.records,r),gbp=view.groups.find(x=>x.currency==='GBP');
 const all=payload.records.filter""")
a=once(a,"const verified=x=>x.kind==='complete'","const verified=x=>x.advertisingEvidence?.calculationPolicy!=='hold'&&x.kind==='complete'")
a=once(a,"['WEBSITE','EBAY','DIRECT']","['WEBSITE','EBAY','DIRECT',...(group('OTHER').length?['OTHER']:[])]")
a=once(a,'return {...total(rows),channels,daily,products:',"""return {...total(rows),estimated:gbp?.estimated??0,unresolved:gbp?.unresolved??0,missing:gbp?.missing??0,provisional:gbp?.provisional??0,
  channels,daily,products:""")
write(p,a)
p='herald/entry.mjs'
a="import {financeURL} from '../omniscience/scope.mjs?build=grand1';\n"+read(p).replace("'/admin/omniscience/'","financeURL(range)")
a=once(a,"k==='WEBSITE'?'Website':'Direct'","k==='WEBSITE'?'Website':k==='OTHER'?'Other marketplace':'Direct'")
a=block(a,'  if(now&&now.covered<now.n)','  const idea=search',"""  if(now&&now.covered<now.n)list.push(['Review commercial evidence',now.estimated+' estimated · '+now.unresolved+' unresolved. '+now.missing+' missing acquisition costs. Check the same dates in OMNISCIENCE.',financeURL(range)]);
""")
a=once(a,"   'GBP only · '","   now.estimated+' estimated orders · '+now.unresolved+' unresolved · '+now.provisional+' with provisional advertising evidence',\n   'GBP only · '")
write(p,a)
stamp('herald','herald-1b31907e42c6586b')
