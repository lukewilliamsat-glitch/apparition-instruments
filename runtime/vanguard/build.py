from pathlib import Path
root=Path('static')

def patch(path,a,b):
 p=root/path;s=p.read_text();assert s.count(a)==1,(path,a[:120],s.count(a));p.write_text(s.replace(a,b))
# Route-backed tabs share one navigation entry. Existing routes, authentication,
# tool controllers, exports, saved template actions and deep links stay intact.
p=root/'admin/application.mjs';s=p.read_text()
a=s.index('export const adminRoutes=[');b=s.index('].map(([id,label,href,group])',a)
rows=s[a:b];import re
routes=re.findall(r"\['[^']+','[^']+','[^']+','[^']+'\]",rows)
assert len(routes)==34 or len(routes)>25,len(routes)
order=['Workspace','Sales','Stock & purchasing','Catalogue','Instruments','THE WORKSHOP','Website','Finance','Operations','Communications','System']
by={g:[] for g in order}
for row in routes:
 g=row.rsplit("'",2)[1];assert g in by,g;by[g].append(row)
# Retain hidden route metadata for breadcrumb descriptions but no duplicate nav item.
rows2='export const adminRoutes=[\n'+'\n'.join(' '+','.join(by[g])+',' for g in order if by[g])+'\n'
s=s[:a]+rows2+s[b:]
s=s.replace("'Email template studio','/admin/email-templates/'","'Communications','/admin/email-templates/'")
s=s.replace("if(r.id==='landed-cost'||r.id==='external')continue;","if(['landed-cost','external','omniscience','dominion','email'].includes(r.id))continue;")
# Companion routes remain in the shell, the sidebar highlights their shared parent.
s=s.replace("const paint=()=>{const id=workspaceFor(d.location),route=adminRoutes.find(r=>r.id===id);",'''const tabsFor=id=>['overview','omniscience','dominion'].includes(id)?[
  ['overview','Overview','/admin/overview/'],['omniscience','Financials','/admin/omniscience/'],['dominion','Stock & packing','/admin/dominion/']
 ]:['templates','email'].includes(id)?[['templates','Templates','/admin/email-templates/'],['email','Preview','/admin/email-preview/']]:null;
 const parentFor=id=>({omniscience:'overview',dominion:'overview',email:'templates',external:'marketplace'}[id]||id);
 const paint=()=>{const id=workspaceFor(d.location),route=adminRoutes.find(r=>r.id===id),parent=adminRoutes.find(r=>r.id===parentFor(id));''')
s=s.replace("(id==='external'?'marketplace':id)","parentFor(id)")
s=s.replace("context.textContent=(route?.group||'Workspace')+' / '+(route?.label||'Workspace');description.textContent=workspaceDescriptions[id]||'';",'''const tabs=tabsFor(id);context.textContent=(parent?.group||'Workspace')+' / '+(parent?.label||'Workspace')+(tabs&&id!==parentFor(id)?' / '+tabs.find(t=>t[0]===id)[1]:'');description.textContent=workspaceDescriptions[id]||'';
  const previous=chrome.querySelector('[data-command-subtabs]');if(previous)previous.remove();
  if(tabs){const sub=uiNode(d,'nav',undefined,'command-subtabs');sub.dataset.commandSubtabs='true';sub.setAttribute('aria-label',parent.label+' views');for(const [key,label,url] of tabs){const a=exit(uiNode(d,'a',label));a.href=url;if(key===id)a.setAttribute('aria-current','page');sub.append(a);}description.after(sub);}''')
assert 'parentFor(id)' in s and 'data-command-subtabs' in s;p.write_text(s)
# One cache version for all callers of the changed shell and stylesheet.
for name in ['admin/admin-gate.mjs','admin/orders-admin-gate.mjs']:
 patch(name,'application.mjs?build=marketplace116a','application.mjs?build=vanguard1')
# Version every HTML reference to changed gates, preserving the gate selection.
for p in root.rglob('*.html'):
 s=p.read_text();t=re.sub(r'(?<![\w-])(orders-admin-gate|admin-gate)\.mjs\?build=[\w.-]+',r'\1.mjs?build=vanguard1',s)
 if t!=s:p.write_text(t)
p=root/'admin/application.css';p.write_text(p.read_text()+'''\n.command-subtabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 22px;padding:0 0 10px;border-bottom:1px solid #393a3b}.command-subtabs a{display:block;padding:10px 15px;text-decoration:none;color:#d8d5ce;background:#1b1c1e;border:1px solid #3c3c3c;border-radius:4px;font-size:13px;font-weight:600;line-height:1.3}.command-subtabs a[aria-current=page]{background:#292617;border-color:#c1af7b;color:#e0ce96}.command-subtabs a:focus-visible{outline:2px solid #d7c18a;outline-offset:2px}@media(max-width:500px){.command-subtabs{gap:4px}.command-subtabs a{padding:9px 10px}}\n''')
# The queue must not mistake pending network reads for real financial exceptions.
p=root/'admin/orders/reconciliation-worklist.mjs';s=p.read_text();s=s.replace("const outstanding=", "const outstanding=")
s=s.replace("outstanding=eligible.filter(x=>!x.tags.includes('ready')),unchecked=outstanding.filter(x=>x.tags.includes('unchecked')).length;", "outstanding=eligible.filter(x=>!x.tags.includes('ready')&&!x.tags.includes('unchecked')),pending=eligible.filter(x=>x.tags.includes('unchecked')),unchecked=pending.length;")
s=s.replace("status.textContent=(outstanding.length-unchecked)+' to review · '+checked+'/'+eligible.length+' checked'+(unchecked?' · '+unchecked+' pending':'');", "status.textContent=unchecked?(checked?'Checking · '+outstanding.length+' identified for review':'Checking financial evidence…')+' · '+checked+'/'+eligible.length+' checked · '+unchecked+' pending':outstanding.length+' to review · '+checked+'/'+eligible.length+' checked';")
s=s.replace("const n=opt.value==='all'?outstanding.length:outstanding.filter(x=>x.tags.includes(opt.value)).length;", "const n=opt.value==='all'?outstanding.length:opt.value==='unchecked'?pending.length:outstanding.filter(x=>x.tags.includes(opt.value)).length;")
s=s.replace("const chosen=select.value==='all'?outstanding:outstanding.filter(x=>x.tags.includes(select.value));", "const chosen=select.value==='all'?outstanding:select.value==='unchecked'?pending:outstanding.filter(x=>x.tags.includes(select.value));")
s=s.replace("'No matching outstanding orders.'", "unchecked?'Financial checks are still running; pending orders are not review exceptions.':'No matching outstanding orders.'")
s=s.replace("'review':'Other review / estimates'", "'review':'Other review / estimates'")
s=s.replace("review:'Other review / estimates'","review:'Financial evidence review'")
s=s.replace("summary?.advertisingReview?.reasons?.[0]||", "(tags.includes('advertising')?summary?.advertisingReview?.reasons?.[0]:null)||summary?.calculation?.conflicts?.[0]||")
assert 'pending=eligible' in s;p.write_text(s)
patch('admin/orders/app.mjs','reconciliation-worklist.mjs?build=nexus-autonomy','reconciliation-worklist.mjs?build=vanguard1')
patch('admin/orders/index.html','data-admin-entry="./app.mjs?build=apex1','data-admin-entry="./app.mjs?build=vanguard1')
# Prevent accidental verified-zero evidence for a paid material; allow unknown
# amounts to be left blank so the saved material estimate is used.
patch('admin/quartermaster/history-entry.mjs',"field('Verified packaging total (£), if evidenced',verified),field('Actual postage (£), if evidenced',postage)","field('Verified packaging total (£) — leave blank to use the recorded material estimate',verified),field('Actual postage (£) — leave blank if unknown',postage)")
patch('admin/quartermaster/history-entry.mjs',"const preview=await call('preview',data);", "const preview=await call('preview',data);")
# The server side rejects contradictory zero values. Show selected material
# estimates on the saved record so the owner can identify discrepancies.
patch('admin/quartermaster/history-entry.mjs',"item.quantity+' × '+item.title", "item.quantity+' × '+item.title+(item.estimateMinor==null?'':' · recorded estimate '+pounds(item.estimateMinor))")
p=root/'admin/quartermaster/index.html';s=p.read_text();t=re.sub(r'history-entry\.mjs\?build=[\w.-]+','history-entry.mjs?build=vanguard1',s);assert t!=s;p.write_text(t)
patch('admin/quartermaster/history-entry.mjs',"const postage=el('input','',{inputMode:'decimal'});","const postage=el('input','',{inputMode:'decimal'});\n  const verifiedZero=el('input','',{type:'checkbox'}),postageZero=el('input','',{type:'checkbox'});")
patch('admin/quartermaster/history-entry.mjs',"field('Actual postage (£) — leave blank if unknown',postage));","field('Confirm packaging genuinely cost £0.00',verifiedZero),field('Actual postage (£) — leave blank if unknown',postage),field('Confirm actual postage genuinely cost £0.00',postageZero));")
patch('admin/quartermaster/history-entry.mjs',"postageMinor:id?amount(postage):null};","postageMinor:id?amount(postage):null,verifiedZero:verifiedZero.checked,postageZero:postageZero.checked};\n    if(data.verifiedMinor===0&&!data.verifiedZero)throw Error('Leave packaging blank to use its recorded estimate, or confirm the evidenced zero cost.');\n    if(data.postageMinor===0&&!data.postageZero)throw Error('Leave postage blank if unknown, or confirm the evidenced zero cost.');")
