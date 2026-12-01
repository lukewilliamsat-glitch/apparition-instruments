import re

def edit_admin(files):
    key='backend/component-data.mjs'
    s=files[key].decode()
    s=s.replace("const list=async()=>{", """// Keep large legacy embedded photos off the Admin index and aggregate save preflight.
 const summaryColumns='id,sku,name,category,manufacturer,description,specs,product_content,active,individually,in_kits,sale_price,kit_price,kit_price_quantity';
 const list=async()=>{""")
    s=s.replace("read('components'),read('inventory'),read('component_internal')", "read('components','?select='+summaryColumns),read('inventory'),read('component_internal')")
    s=s.replace('return Object.freeze({list,listReferences,changeStock,async remove(id){',"""return Object.freeze({list,listReferences,changeStock,async imageFor(id){
   const rows=await read('components','?select=image&id=eq.'+encodeURIComponent(id));
   if(rows.length!==1)throw new Error('Component image could not be loaded. Refresh and try again.');
   return rows[0].image;
 },async remove(id){""")
    s=s.replace('kit_price_quantity:record.kitPriceQuantity??null,image:record.image};','kit_price_quantity:record.kitPriceQuantity??null,...(!old||Object.hasOwn(input,\'image\')?{image:record.image}:{})};')
    s=s.replace("'?id=eq.'+encodeURIComponent(record.id),component", "'?id=eq.'+encodeURIComponent(record.id)+'&select='+summaryColumns,component")
    s=s.replace("return componentFromRow(updated,{quantity:", "return componentFromRow({...updated,image:record.image},{quantity:")
    s=s.replace("if(!response.ok)throw new Error(label+' is unavailable ('+response.status+'). No browser-local data was used.');","""if(!response.ok){
  let details;try{details=await response.json();}catch{}
  const hint=details?.code==='57014'?' The shared request timed out.':response.status===401||response.status===403?' Recheck your Admin session.':'';
  throw new Error(label+' is unavailable ('+response.status+').'+hint+' No browser-local data was used.');
 }""")
    files[key]=s.encode()
    key='admin/admin.mjs'
    s=files[key].decode()
    assert 'function openEditor(id=null){editing=id;' in s
    s=s.replace('function openEditor(id=null){editing=id;', '''async function openEditor(id=null){
 const request=++imageVersion;
 let savedImage=null;
 if(id && repository.imageFor){
  try{savedImage=await repository.imageFor(id);}
  catch(error){if(imageVersion===request)message(error.message);return;}
  if(imageVersion!==request)return;
 }
 editing=id;''')
    s=s.replace('draftImage=item.image??null;', 'draftImage=repository.imageFor?savedImage:item.image??null;originalImage=draftImage;')
    s=s.replace('async function openEditor(id=null){','let originalImage=null;\nasync function openEditor(id=null){')
    s=s.replace('image:draftImage,salePrice:',"...(!editing||draftImage!==originalImage?{image:draftImage}:{}),salePrice:")
    files[key]=s.encode()
    key='admin/data.mjs'
    s=files[key].decode()
    s=s.replace("capacitors:'Capacitors',", "capacitors:'Capacitors',resistors:'Resistors',",1)
    s=s.replace(" capacitors:['Value'", " resistors:['Resistance','Tolerance','Power rating','Construction','Series','Reference'],\n capacitors:['Value'",1)
    s=s.replace(" const specs=Object.fromEntries", " const specs=Object.fromEntries",1)
    where=" for(const key of ['salePrice','kitPrice','internalUnitCost'])"
    assert where in s
    s=s.replace(where,""" if(item.category==='resistors'){
  const match=/^(\\d+(?:\\.\\d+)?)\\s*(Ω|kΩ|MΩ)$/u.exec(specs.Resistance||'');
  const ohms=match?Number(match[1])*({Ω:1,kΩ:1000,MΩ:1000000}[match[2]]):NaN;
  if(!Number.isFinite(ohms)||ohms<=0||ohms>1e12)throw new Error('Enter resistance with a unit, for example 1.1 kΩ, 2200 Ω or 1 MΩ.');
  specs.Resistance=Number(ohms.toPrecision(12))+' Ω';
 }
"""+where)
    files[key]=s.encode()
    files['admin/admin-gate.mjs']=re.sub(rb'component-data\.mjs(?:\?[^"\']*)?',b'component-data.mjs?v=115d',files['admin/admin-gate.mjs'])
    for page in ('admin/index.html','admin/ironclad/index.html'):
        files[page]=re.sub(rb'admin-gate\.mjs(?:\?[^"\']*)?',b'admin-gate.mjs?v=115d',files[page])
    for key in ('admin/index.html','admin/admin.mjs','admin/application.mjs','backend/component-data.mjs'):
        files[key]=re.sub(rb'((?:admin|application|component-data|data)\.mjs)(?:\?[^\s"\'<>]*)?',rb'\1?v=115d',files[key])
