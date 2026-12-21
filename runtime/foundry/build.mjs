import fs from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>fs.readFileSync(p,'utf8'),dir='static/admin/ironclad/',source='runtime/foundry/';
const version='ledger-'+createHash('sha256').update(['ui.mjs','ui.css','build.mjs'].map(f=>read(source+f)).join('')).digest('hex').slice(0,16);
function patch(file,edits){
 let txt=read(dir+file);
 for(const [from,to] of edits){
  let after=txt.replace(from,()=>to);
  if(after===txt)throw Error(file+' missing '+from);
  txt=after;
 }
 fs.writeFileSync(dir+file,txt);
}
const rev=[/ledger-86f9f1c4e1dd8af6/g,version];
patch('entry.mjs',[rev,['marketplace116a',version]]);
patch('index.html',[rev]);
patch('armoury.css',[[/$/,'\n'+read(source+'ui.css')]]);
patch('repository.mjs',[
 ["kind.startsWith('116a_')?", "kind==='foundry'?'ironclad_foundry':kind.startsWith('116a_')?"],
 ['if(!r.ok){',"if(!r.ok){if(kind==='foundry'&&r.status===404)throw Error('Manufacturing is not activated.');"],
 ['return {purchaseRead:',"return {foundry:(p_action,p_body,p_request,signal)=>rpc('foundry',{p_action,p_body,p_request},signal),purchaseRead:"],
 ['const {payment,...body}=payload;',`if(action==='foundrySave'||action==='foundryMake')return rpc('foundry',{p_request:id,p_action:action==='foundrySave'?'save':'make',p_body:payload});
   const {payment,...body}=payload;`]
]);
patch('app.mjs',[
 ["const names={inventory:", "const names={overview:'Overview',manufacturing:'Manufacturing',inventory:"],
 [/let view=location.hash.*?;/,"let view=location.hash==='#suppliers'?'suppliers':Object.hasOwn(names,params.get('view'))?params.get('view'):'inventory';"],
 ["'IRONCLAD: The Armoury'","'IRONCLAD'"],["'COMMAND / NOCTURNE'","'COMMAND / WORKSHOP'"],
 ["'Procurement, precision matching and acquisition evidence.'","'Stock, purchases and finished builds.'"],
 [/ const buttons=\{\};for\(const \[key,label\].*?\n/,' '+read(source+'ui.mjs')+'\n'],
 [/  for\(const \[k,b\] of Object.entries\(buttons\).*?\n/,'  drawNav();\n'],
 ["return keyOk(b.id)&&","return !String(b.evidence||'').startsWith('Foundry ')&&keyOk(b.id)&&"],
 ['const renderers={','const renderers={overview,manufacturing,'],
 ['function go(name,params={}){view=name;',`function go(name,params={}){if(ended)return;view=name;
  const url=new URL(location.href);url.hash='';url.search='';url.searchParams.set('view',name);
  root.ownerDocument.defaultView.history.replaceState(null,'',url);`],
 ["const q=field('Search purchases'", "box.append(actions(button('Plan a treble bleed purchase',()=>go('manufacturing'))));\n  const q=field('Search purchases'"],
 ['lines:record?.lines??[],payment:', 'lines:record?.lines??p.raw??[],intent:p.intent,payment:'],
 ['{draft,lines,payment,quick}', '{draft,lines,payment,quick,intent}'],
 ['value:draft?.notes,max:300','value:draft?.notes??intent,max:300'],
 ["actions(button('Digital asset',","stockMenu(button('Edit component',"],
 ["[r.origin,r.purchase_ref,r.receipt_ref,r.supplier]","[r.evidence?.startsWith('Foundry ')?'Manufactured · '+r.evidence:r.origin,r.purchase_ref,r.receipt_ref,r.supplier]"],
 ["button('Batches',","button('Cost evidence',"],["section('Acquisition batches'","section('Acquisition evidence'"],
 [",supplier,batch,measured]",",supplier,measured]"],
 ["batchId:batch.value(),",""],
 ["for(const b of area.querySelectorAll('button'))b.disabled=true;", "const locked=[...area.querySelectorAll('button:enabled,input:enabled,select:enabled'),...nav.querySelectorAll('button:enabled')];for(const b of locked)b.disabled=true;"],
 ["finally{mutation=false;for(const b of area.querySelectorAll('button'))b.disabled=false;}", "finally{mutation=false;for(const b of locked)if(b.isConnected)b.disabled=false;}"]
]);
