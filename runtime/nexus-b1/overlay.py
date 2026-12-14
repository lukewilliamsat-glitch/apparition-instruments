from pathlib import Path
import re,sys
root=Path(sys.argv[1])
def patch(path,*changes):
 f=root/path
 s=f.read_text()
 for old,new in changes:
  assert s.count(old)==1,(path,old[:70])
  s=s.replace(old,new)
 f.write_text(s)
def region(path,a,b):
 s=(root/path).read_text()
 return s[s.index(a):s.index(b,s.index(a))]
orders='admin/orders/'
omni='admin/omniscience/'
market='admin/marketplace/'
patch('backend/providers.mjs',("'rpc/command63_financial_batch'","'rpc/command63_financial_nexus','rpc/command63_financial_batch'"))
for folder in (orders,omni,market):
 p=folder+'index.html'
 f=root/p
 s=f.read_text()
 v=re.sub(r'(\./(?:entry|app|workspace)\.mjs\?build=)[\w-]+',r'\g<1>nexus-b1',s)
 assert v!=s
 f.write_text(v)
p=orders+'financial-record.mjs'
patch(p,('providers.mjs?build=eclipse115ea','providers.mjs?build=nexus-b1'),
 ('  async evidence(orderId){',"""  async nexus(ids,expected=null){
   if(!ids.length||ids.length>100||!ids.every(uuid)||new Set(ids).size!==ids.length)throw fail('Invalid finance scope.');
   const {result:v}=await rpc('nexus',{p_order_ids:ids,p_expected:expected},4500000);
   if(v?.version!==1||!hash(v.scopeRevision)||v.records?.length!==ids.length||
     new Set(v.records.map(r=>r.orderId)).size!==ids.length||v.records.some(r=>!ids.includes(r.orderId)||
     r.policyVersion!=='nexus-b1.1'||!hash(r.evidenceVersion)||!hash(r.orderBasisHash)))throw fail('Financial scope changed. Reload.');
   return v;
  },
  async evidence(orderId){"""),
 ("if(!response.ok&&[400","if(name==='nexus'&&!response.ok)throw fail('Evidence unavailable or changed. Reload the order.');\n   if(!response.ok&&[400"))
(root/orders/'nexus.mjs').write_text(Path('nexus.mjs').read_text())
p=orders+'app.mjs'
patch(p,(region(p,'import {enrichFinancialRows}',"\n"),"import {register} from './nexus.mjs?build=nexus-b1';"),
 ('financial-record.mjs?build=sentinel77a-c1','financial-record.mjs?build=nexus-b1'),
 ('financial-order.mjs?build=watchtower-b2-consistency','financial-order.mjs?build=nexus-b1'),
 (region(p,"import {financeSummary","\n"),''),
 (region(p,' read:()=>createFinancialRepository(),',' onStatus:'),' read:()=>register(createFinancialRepository(),records),\n'),
 (region(p,'   const summary=row.summary','   return [row.orderId,summary];'),'   const summary=row.summary;\n'),
 ('summary-loader.mjs?build=sentinel77a-c1' if 'summary-loader.mjs?build=sentinel77a-c1' in (root/p).read_text() else region(p,'summary-loader.mjs?',"'"),'summary-loader.mjs?build=nexus-b1'),
 (' partial contribution · estimated costs',' partial contribution · incomplete'))
patch(orders+'summary-loader.mjs',("scope='';onStatus(error.message","onRows(ids,ids.map(orderId=>({orderId,attention:true})),false);onStatus(error.message"))
patch(orders+'financial-order.mjs',('financial-record.mjs?build=marketplace116','financial-record.mjs?build=nexus-b1'),
 ('profitability.mjs?build=watchtower-b2-consistency','profitability.mjs?build=nexus-b1'),
 ('recordedEvidence:()=>financialRepository.evidence(order.id)','recordedEvidence:expected=>financialRepository.nexus([order.id],expected)'))
p=orders+'profitability.mjs'
patch(p,(region(p,'import {resolveFinancialEvidence','\n'),"import {summary} from './nexus.mjs?build=nexus-b1';"),
 ("let missing=[]","let effective=null,revision=null,edited=false;let missing=[]"),
 ("function editDraft(value){draft=value;persistence.update(value,", "function editDraft(value){draft=value;persistence.update(manual(value),"),

 ('function editDraft(value){draft=value;',"""function manual(value){
  // Read-time acquisition, packing and untouched postage never become a saved override.
  const saved=structuredClone(initialDocument);
  for(const k of ['fees','feesComplete','adjustments','discount'])saved[k]=structuredClone(value[k]);
  if(value.costs.shipping.source==='Admin recorded actual postage for the order.'||
    value.costs.shipping.minor!==effective.shipping)saved.costs.shipping=structuredClone(value.costs.shipping);
  return saved;
 }
 function editDraft(value){edited=true;draft=value;message='Local preview only. Saving requires current server evidence.';"""),
 (region(p,'  const result=summarise','  const state='),"""  const result=edited?financeSummary(draft):effective||{status:'Awaiting verified evidence',contribution:null},c=result.calculation;
"""),
 ("const state=conflicts.length?", "const state=edited?'Local preview':conflicts.length?"),
 ('transaction.reduce((n,f)=>n+(c?.fees.find(x=>x.id===f.id)?.minor??0),0)',"c?.fees?.length&&transaction.every(f=>Number.isSafeInteger(c.fees.find(x=>x.id===f.id)?.minor))?transaction.reduce((n,f)=>n+c.fees.find(x=>x.id===f.id).minor,0):null"),
 ('const transactionTotal=transaction.length','const transactionTotal=!edited?(historicalCombined?null:c?.transactionMinor):transaction.length'),
 ('amount(discounts==null?null:discounts+lineDiscounts)','amount(!edited?c?.discountDisplayMinor:discounts==null?null:discounts+lineDiscounts)'),
 ('const disabled=locked','const disabled=!effective||locked'),
 ('try{persistence.update(draft,','try{await recordedEvidence(revision);persistence.update(manual(draft),'),
 ('The record could not be saved. Your inputs are retained.','Check the save status. If evidence changed, reload before retrying.'),
 (region(p,'   const value=await recordedEvidence();','  finally{loading='),"""   const value=await recordedEvidence(),row=value.records[0];
   if(disposed)return;
   if(row.orderBasisHash!==snapshot.record.orderBasisHash||row.savedFinanceRevision!==snapshot.record.revision||
    !row.document||!row.calculation||!snapshot.record.orderBasisMatches)throw Error(row.reason||'Basis or revision changed.');
   effective={...summary(row),shipping:row.document.costs.shipping.minor};revision=value.scopeRevision;
   draft=structuredClone(row.document);conflicts=row.calculation.conflicts;
   panel.dataset.evidence=row.evidenceVersion;
   message='Current evidence loaded. Saved history is unchanged.';
  }catch(error){if(!disposed){effective=null;conflicts=['Evidence unavailable. Reload before editing.'];message=error.message;}}
"""))
p=omni+'watchtower-repository.mjs'
patch(p,(region(p,'import {projectRows','export function financeRepository'),""),
 (region(p,' async function readRaw',' return {...original,orders,aggregate};'),Path('report.mjs').read_text()))
p=omni+'entry.mjs'
patch(p,('watchtower-repository.mjs?build=watchtower-b2-consistency','watchtower-repository.mjs?build=nexus-b1'),
 ("'Current order evidence'","'Current commercial evidence · classified tests excluded'"),
 ('Uses the same live','Saved reporting above includes all payments and refunds including tests. Current commercial reporting uses the same live'),
 ('250 orders or fewer','500 orders or fewer'),
 ('state.aggregate=summary;state.orders=orders.rows;',"""if(summary?.currentEvidence?.state==='loaded'&&summary.currentEvidence.revision!==orders.revision)throw Error('Evidence changed. Reload this period.');
   state.aggregate=summary;state.orders=orders.rows;"""),
 ("state[kind]=page.rows;", "if(kind==='orders'&&state.aggregate?.currentEvidence?.state==='loaded'&&page.revision!==state.aggregate.currentEvidence.revision)throw Error('Evidence changed. Reload period.');state[kind]=page.rows;"),
 ("r.currentEvidence?.contribution,r.currency","r.currentEvidence?.contribution,r.currency"))
p=market+'workspace.mjs'
patch(p,("import {historyWindows}", """import {createFinancialRepository} from '../orders/financial-record.mjs?build=nexus-b1';
import {preview} from '../orders/nexus.mjs?build=nexus-b1';
import {historyWindows}"""),
 ("local=page.rows;localTotal", """local=await preview(page.rows,createFinancialRepository({auth}));localTotal"""),
 ("'Last synchronised','History'","'Last synchronised','Current ECLIPSE contribution','History'"),
 ("   orderSyncHistory(row)","   row.nexusPreview,orderSyncHistory(row)"))
# Share the actual Orders cell between the application and the transport fixture.
p=orders+'app.mjs'
body=region(p," summaryCell.append(el('span'"," row.insertBefore(summaryCell")
patch(p,("import {register}", "import {register,paintCell}"),(body," paintCell({summaryCell,summary,el,money,summaryState,testView,attempts});\n"))
with (root/orders/'nexus.mjs').open('a') as stream:
 stream.write("\nexport function paintCell({summaryCell,summary,el,money,summaryState,testView,attempts}){\n"+body.replace("summary?.partial?.estimated","summary?.partial")+"}\n")
patch(orders+'profitability.mjs',('loading=false;if(!disposed){inputs.rebuild();paint();}', 'loading=false;if(!disposed){inputs.rebuild();persistence.onWork(false);paint();}'))
patch(orders+'financial-order.mjs',('onWork:working=>{reload.disabled=working','onWork:working=>{reload.disabled=stale||working'))
# Old ledger paths remain available, but cannot be mistaken for effective performance.
patch(orders+'app.mjs',("finance-ui.mjs?build=sentinel77a-c1","finance-ui.mjs?build=nexus-b1"))
patch(orders+'finance-ui.mjs',("Marketplace contribution & data coverage","Saved financial history · includes classified tests"),
 ("Already loaded external Orders only. Financial saving is not active. Unknown costs and fees are excluded from contribution totals, not assumed zero.","Loaded external orders only. Historical coverage includes test transactions. See OMNISCIENCE for current commercial performance."))
patch(omni+'entry.mjs',("v==null?'Not available':display(v,c)","v==null?(kind==='test excluded'?'Test excluded':kind==='review'?'Requires review':'Not available'):display(v,c)"),
 ("}catch(error){if(!signal.aborted)errLine.textContent=error.message;}\n  finally{if(reading===read){reading=null;if(!stop.signal.aborted)paint();}}\n }\n rf.addEventListener","}catch(error){if(!signal.aborted){state.valid=false;errLine.textContent=error.message;}}\n  finally{if(reading===read){reading=null;if(!stop.signal.aborted)paint();}}\n }\n rf.addEventListener"))
p=orders+'financial-inputs.mjs'
patch(orders+'profitability.mjs',('financial-inputs.mjs?build=coronation122b','financial-inputs.mjs?build=nexus-b1-integrity'),
 ("['Component acquisition costs',amount(c?.cogsMinor)", "['Material-only subtotal',amount(c?.materialOnlyMinor),'Excluded from landed acquisition and partial contribution'],\n   ['Component acquisition costs',amount(c?.cogsMinor)"))
patch(p,("const manualPostage=", "const zeroPrefix='Admin verified zero fee against: ';\nconst zeroReference=/^[A-Za-z0-9][A-Za-z0-9 /._#-]{5,119}$/;\nconst manualSource=source=>source===manualFee||source?.startsWith(zeroPrefix);\nconst manualPostage="),
 ("row.source!==manualFee","!manualSource(row.source)"),
 ("f.source!==manualFee","!manualSource(f.source)"),
 ("""   field(title,row?.actualMinor??row?.amountMinor??null,amount=>{
    const next=updateFee(getDraft(),key,amount,amount===null?'unknown':'confirmed',manualFee);
    next.feesComplete=[category,'advertising'].every(k=>next.fees.some(f=>f.category===k&&f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor)))
     &&next.fees.every(f=>f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor));
    edit(next);
   });""","""   const label=element(d,'label',title+' zero-fee statement or receipt reference');
   const reference=element(d,'input');
   reference.type='text';reference.maxLength=120;
   reference.value=row?.source?.startsWith(zeroPrefix)?row.source.slice(zeroPrefix.length):'';
   label.append(reference);
   let amount=row?.actualMinor??row?.amountMinor??null;
   label.hidden=amount!==0;reference.hidden=label.hidden;
   const apply=value=>{
    amount=value;label.hidden=value!==0;reference.hidden=label.hidden;
    const proof=reference.value.trim();
    if(value===0&&!zeroReference.test(proof))throw Error('Enter a specific statement or receipt reference for the zero fee.');
    const next=updateFee(getDraft(),key,value,value===null?'unknown':'confirmed',value===0?zeroPrefix+proof:manualFee);
    const required=order.channel==='EBAY'?[category,'advertising']:[category];
    next.feesComplete=required.every(k=>next.fees.some(f=>f.direction==='charge'&&(f.category===k||f.includes?.includes(k))&&
     f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor)))&&next.fees.every(f=>f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor));
    edit(next);
   };
   const amountInput=field(title,amount,apply);
   sections.append(label);
   reference.addEventListener('input',()=>amountInput.dispatchEvent(new Event('input')));
"""),
 ("  });\n }\n function rebuild", "  });\n  return input;\n }\n function rebuild"))
# Keep cached copies of all affected entry modules separate from the sealed original.
for file in root.rglob('*'):
 if file.suffix not in ('.mjs','.html'):continue
 source=file.read_text()
 if '?build=nexus-b1' in source:
  file.write_text(re.sub(r'\?build=nexus-b1(?![\w-])','?build=nexus-b1-integrity',source))
