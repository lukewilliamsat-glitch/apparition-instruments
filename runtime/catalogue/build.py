"""Extend only the verified GRAND CONVERGENCE catalogue and its stock deep links."""
from pathlib import Path
from hashlib import sha256
src=Path(__file__).parent
base=Path('static')
def patch(data,a,b):
    assert data.count(a)==1, a
    return data.replace(a,b)
def section(data,start,end,body):
    i=data.index(start)
    return data[:i]+body+data[data.index(end,i+len(start)):]
def save(name,data):
    (base/name).write_text(data)
def read(name):
    return (base/name).read_text()
def local(name):
    return (src/name).read_text()
for f in ['list.mjs','model.mjs','editor.mjs','review.mjs','catalogue.css']:
    save('admin/'+f,local(f))
page=read('admin/index.html').replace('admin-gate.mjs?v=115d','admin-gate.mjs?v=refine1').replace('admin.mjs?build=omni1','admin.mjs?build=delete1')
save('admin/index.html',patch(page,'</head>','<link rel="stylesheet" href="./catalogue.css?v=delete1"></head>'))
save('admin/admin-gate.mjs',patch(read('admin/admin-gate.mjs'),'component-data.mjs?v=115d','component-data.mjs?v=refine1'))
repo=read('backend/component-data.mjs')
# Opt in to metadata-only saves. Existing users of the repository retain their contracts.
repo=patch(repo,"const changeStock=async(id,value,mode='set')","const changeStock=async(id,value,mode='set',expected)")
repo=patch(repo,'  const next=mode===',"""  if(expected!==undefined&&before.quantity!==expected)throw Error('Stock changed. Reopen Stock and review the new count.');
  const next=mode===""")
repo=patch(repo,'},async save(input,originalId=null){','},async save(input,originalId=null,baseline=null){')
repo=patch(repo,'  const component={id:record.id',"""  if(baseline&&old){
   for(const key of Object.keys(old)){
    if(!['image','stock','internalUnitCost'].includes(key)&&JSON.stringify(old[key])!==JSON.stringify(baseline[key]))
     throw Error('Component changed elsewhere. Reopen to review before saving.');
   }
   if(Object.hasOwn(input,'stock')||Object.hasOwn(input,'internalUnitCost')||Object.hasOwn(input,'stockUnit'))
    throw Error('Manage existing quantities through Stock.');
  }
  const component={id:record.id""")
repo=patch(repo,"  }else{\n   await write('component_internal'", "  }else if(!baseline){\n   await write('component_internal'")
save('backend/component-data.mjs',repo)
app=read('admin/admin.mjs')
app=app[app.index('import {renderAssemblies}'):]
app=app.replace(',normaliseManufacturer','')
app=section(app,'import {createPublicOptionRepository}', 'import {findOption','')
app=section(app,'async function loadComponents()', 'function collectSpecs()',repo[repo.index('const previews='):repo.index('export function createPublicComponentRepository')]+local('controller.mjs')+'\n')
app=patch(app,'async function openEditor(id=null)','async function openEditor(id=null,tab=0)')
app=patch(app,' editing=id;const item='," if(closed)return;changedSpecs.clear();editing=id;const item=")
app=patch(app,'manufacturerOptions(item.manufacturer,item.manufacturerKey);',"""baseline=id?item:null;manufacturerOptions(item.manufacturer,item.manufacturerKey);originalMaker=field('manufacturerChoice').value;""")
app=patch(app,' if(value&&!selected&&!choices.some(([key])=>key===value))',""" if(selected&&!choices.some(([key])=>key===selected)){const o=el('option','Saved: '+(value||selected));o.value='__legacy__';select.append(o);}
 else if(value&&!selected&&!choices.some(([key])=>key===value))""")
app=patch(app," field('manufacturer').value=value;"," if(selected&&select.selectedIndex<0)select.value='__legacy__';\n field('manufacturer').value=value;")
app=section(app,"$('#component-dialog').showModal();document.dispatchEvent", 'function stockMode()',"""editor.start(item,()=>draftImage,tab);$('#component-dialog').showModal();}
""")
app=patch(app,'stockId=id;stockForm.reset();',"""stockId=id;stockBaseline=item.stock;if(!$('#cc-stock-link'))bindStock();$('#cc-stock-link').href=stockURL(id);stockForm.reset();""")
app=patch(app,'await repository.changeStock(stockId,stockForm.elements.quantity.value,stockForm.elements.mode.value);await loadComponents();render();',"""const wanted=Number(stockForm.elements.quantity.value)+(stockForm.elements.mode.value==='adjust'?stockBaseline:0);
 await repository.changeStock(stockId,stockForm.elements.quantity.value,stockForm.elements.mode.value,stockBaseline);await loadComponents();render();
 if(records.find(r=>r.id===stockId)?.stock!==wanted)throw Error('Stock could not be verified. Reopen Stock before retrying.');""")
app=patch(app,"for(const b of document.querySelectorAll('[data-close]'))","for(const b of document.querySelectorAll('[data-close]:not([data-close=component-dialog])'))")
app=section(app,"for(const b of document.querySelectorAll('[data-view]'))",'function priceVisibility()','')
app=patch(app,'draftImage=image;imagePreview();','draftImage=image;imagePreview();editor.preview();')
# Do not revive a cleared specification from a stale dictionary key.
app=patch(app,'...draftTech.potentiometer,...resolved.technicalSpecs.potentiometer','...resolved.technicalSpecs.potentiometer')
app=patch(app,"input(label,key,values.Resistance,'input')","input(label,key,values.Resistance??(resistance(draftSpecs.Resistance)/1000||''),'input')")
app=patch(app,"input(label,key,values.resistorKohms,'input')","input(label,key,values.resistorKohms??(resistance(draftSpecs.Resistor)/1000||''),'input')")
app=patch(app,"}[choice.option_key]):set==='pot_shaft'", "}[choice.option_key]||choice.label):set==='pot_shaft'")
save('admin/admin.mjs',app)
iron=patch(read('admin/ironclad/app.mjs')," if(view==='purchases'&&params.get('q')", """ if(['inventory','batches','movements','sets'].includes(view)&&params.get('component'))filter={componentId:params.get('component').slice(0,160)};
 if(view==='stocktakes'&&params.get('component'))filter={componentIds:params.get('component').slice(0,160)};
 if(view==='purchases'&&params.get('q')""")
save('admin/ironclad/app.mjs',iron)
version='ledger-'+sha256(iron.encode()).hexdigest()[:16]
for f in ['admin/ironclad/index.html','admin/ironclad/entry.mjs']:
    assert 'ledger-d2b273f8ceacc470' in read(f)
    save(f,read(f).replace('ledger-d2b273f8ceacc470',version))
