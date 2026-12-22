from pathlib import Path
root=Path('static')
here=Path(__file__).parent
def patch(path,a,b):
 p=root/path;s=p.read_text();assert s.count(a)==1,(path,a[:90]);p.write_text(s.replace(a,b))
# Inject the reviewed, read-only query helper shared by list and single order.
p=root/'backend/order-data.mjs';s=p.read_text()
anchor='export function createAdminOrderRepository(transport){'
assert s.count(anchor)==1
s=s.replace(anchor,(here/'order-reads.mjs').read_text()+'\n'+anchor)
start=s.index(' async list(){const response=await transport.send(\'orders\'')
end=s.index(' async acknowledgePartialRefund',start)
old=s[start:end]
mapping=old[old.index('return rows.map(row=>(')+len('return rows.map(row=>('):old.index('}));},\n')+1]
assert mapping.startswith('{id:row.id') and mapping.endswith('statusHistory:orderHistory(row)}')
s=s[:start]+''' async list(){return readOrders(transport,null);},
 async get(id){return (await readOrders(transport,checkedOrderId(id)))[0]??null;},
'''+s[end:]
s=s.replace('function orderRecord(row, reviews, deliveries){ /* MAPPING */ }', 'function orderRecord(row, reviews, deliveries){return '+mapping+';}')
assert '/* MAPPING */' not in s
p.write_text(s)
# All Orders and Invoice entry points share one versioned authenticated singleton.
patch('admin/orders-admin-gate.mjs','order-data.mjs?build=ascendancy1','order-data.mjs?build=apex1')
patch('admin/orders/index.html','orders-admin-gate.mjs?build=ascendancy1','orders-admin-gate.mjs?build=apex1')
patch('admin/orders/index.html','data-admin-entry="./app.mjs?build=ascendancy1','data-admin-entry="./app.mjs?build=apex1')
patch('admin/orders/invoice/index.html','../../admin-gate.mjs?build=nocturne89-nexus','../../orders-admin-gate.mjs?build=apex1')
patch('admin/orders/invoice/index.html','data-admin-entry="./app.mjs?build=sentinel77a-c1','data-admin-entry="./app.mjs?build=apex1')
patch('admin/orders/invoice/app.mjs','order-data.mjs?build=sentinel77a-c1','order-data.mjs?build=apex1')
patch('admin/orders/invoice/app.mjs','const record=(await repository.list()).find(order=>order.id===id);','const record=await repository.get(id);')
# The scope and refresh functions are deliberately small standalone modules for tests.
for name in ['refresh.mjs','history.mjs']:
 (root/'admin/orders'/name).write_bytes((here/name).read_bytes())
patch('admin/orders/app.mjs','order-data.mjs?build=ascendancy1','order-data.mjs?build=apex1')
patch('admin/orders/app.mjs',"import {mountFinanceReport} from './finance-ui.mjs?build=nexus-b1-integrity';","import {mountFinanceReport} from './finance-ui.mjs?build=apex1';\nimport {createRefreshControl,readWorkspace} from './refresh.mjs?build=apex1';")
patch('admin/orders/app.mjs','let fulfilmentTable, listEpoch=0;','let fulfilmentTable, listEpoch=0, concealed=false;')
patch('admin/orders/app.mjs',"const aftercareView=new URLSearchParams(location.search).get('view')==='aftercare';","const params=new URLSearchParams(location.search),detailId=params.get('id');\nconst aftercareView=params.get('view')==='aftercare'&&!detailId;")
# Scope rendering never invokes an unnecessary full list. Creation mounts only its own catalogue reader.
patch('admin/orders/app.mjs',"if(creating)mountExternalOrderForm({repository:currentAdminOrderRepository()});","if(creating){$('#order-list').hidden=true;$('#order-detail').hidden=true;mountExternalOrderForm({repository:currentAdminOrderRepository()});}")
# Keep the last load problem independently visible if another action writes the regular message.
patch('admin/orders/index.html','<p id="order-message" role="status"></p>','<p id="order-load-status" role="status" hidden></p><p id="order-message" role="status"></p>')
patch('admin/orders/app.mjs',"if(!order){$('#order-message').textContent='Order not found in shared Orders. Return to the list and refresh.';return;}","if(!order){$('#detail-content').replaceChildren();$('#detail-title').textContent='Order not found';$('#order-status-form').hidden=true;$('#order-message').textContent='Order not found in shared Orders. Return to the list and refresh.';return;}")
p=root/'admin/orders/app.mjs';s=p.read_text()
start=s.index('async function refresh(){')
end=s.index("$('#order-search').addEventListener",start)
s=s[:start]+(here/'workspace-refresh.js').read_text()+'\n'+s[end:]
assert s.count("window.addEventListener('pageshow',refresh);")==1
s=s.replace("window.addEventListener('pageshow',refresh);\ndocument.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});\nrefresh();","window.addEventListener('pageshow',event=>{if(event.persisted)void refreshControl.automatic();});\ndocument.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refreshControl.automatic();});\nif(!creating)void refresh();")
p.write_text(s)
# Preserve an existing report's meaning; fix its bounded reader to cover the selected historical scope.
patch('admin/orders/finance-ui.mjs',"import {commercialOrderDay} from './commercial-date.mjs?build=sentinel77a-c1';","import {commercialOrderDay} from './commercial-date.mjs?build=sentinel77a-c1';\nimport {historyOrderIds,loadHistory} from './history.mjs?build=apex1';")
p=root/'admin/orders/finance-ui.mjs';s=p.read_text()
a="loadSaved.textContent='Load saved finance for loaded orders'"
assert s.count(a)==1
s=s.replace(a,"loadSaved.textContent='Load saved finance for matching orders'")
a="Only already loaded external Orders are included. Load saved finance explicitly, at most 50 order identities and 208 KiB per request. Missing or conflicting records are excluded from contribution totals, never assumed zero."
b="Only already loaded external Orders are included. Load saved finance for the selected dates and channel in bounded batches. Missing or conflicting records are excluded from contribution totals, never assumed zero."
assert s.count(a)==1;s=s.replace(a,b)
start=s.index(" loadSaved.addEventListener('click'")
end=s.index(" const dispose=()=>{disposed=true;epoch++",start)
s=s[:start]+(here/'history-ui.js').read_text()+'\n'+s[end:]
p.write_text(s)

patch('admin/orders/finance-ui.mjs','reportReader?.dispose();saved.clear();loadSaved.disabled=false;}records=value;paint();','reportReader?.dispose();reportReader=null;saved.clear();loadSaved.disabled=false;help.textContent="Order scope changed. Load saved finance for matching orders.";}records=value;paint();')
patch('admin/orders/finance-ui.mjs', "unavailable(){body.replaceChildren(text('p','Order refresh is unavailable. No current financial totals have been assumed.'));}", "unavailable(){epoch++;reportReader?.dispose();reportReader=null;saved.clear();scope='';records=[];loadSaved.disabled=true;help.textContent='Refresh Orders successfully before loading saved finance.';body.replaceChildren(text('p','Order refresh is unavailable. No current financial totals have been assumed.'));}")
# Existing order snapshots and labels are independent of today's catalogue. Extract
# the original pure functions/constants verbatim (retain the old public exports).
p=root/'les-paul-kits/config.mjs';s=p.read_text()
a=s.index('export const specLabels=Object.freeze(');b=s.index('\n',a)
(root/'les-paul-kits/spec-labels.mjs').write_text(s[a:b]+'\n')
p.write_text(s[:a]+"import {specLabels} from './spec-labels.mjs?build=apex1';\nexport {specLabels};"+s[b:])
p=root/'les-paul-kits/snapshot.mjs';s=p.read_text()
a=s.index('export function validateKitSnapshot(record){')
assert s[a:].strip().endswith('}')
(root/'les-paul-kits/snapshot-validation.mjs').write_text(s[a:])
p.write_text(s[:a]+"export {validateKitSnapshot} from './snapshot-validation.mjs?build=apex1';\n")
patch('admin/orders/model.mjs',"../../les-paul-kits/snapshot.mjs?build=sentinel77a-c1","../../les-paul-kits/snapshot-validation.mjs?build=apex1")
patch('admin/orders/view.mjs',"../../les-paul-kits/config.mjs?build=sentinel77a-c1","../../les-paul-kits/spec-labels.mjs?build=apex1")
