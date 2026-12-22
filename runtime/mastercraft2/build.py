"""Project MASTERCRAFT: a small overlay on the VANGUARD release."""
from pathlib import Path
import re,shutil,hashlib
src=Path(__file__).resolve().parent
root=Path('static').resolve()
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
def inventory():
    return {str(p.relative_to(root)):digest(p) for p in root.rglob('*') if p.is_file()}
start=inventory()
def copy(name, target):
    out=root/target
    assert not out.exists(), target
    out.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src/name,out)
def edit(path, old, new, count=1):
    dest=root/path
    data=dest.read_text()
    assert data.count(old)==count,(path,old[:50],data.count(old))
    dest.write_text(data.replace(old,new))
def between(path, left, right, new):
    data=(root/path).read_text()
    i=data.index(left)
    edit(path,data[i:data.index(right,i)],new)
# Pin revision one of the circuit, connection instructions and renderer.
# Exclude basket and live catalogue imports from the printed guide path.
frozen=root/'initiation/v1'
def pin(file):
    rel=file.relative_to(root)
    assert rel.parts[0] in ('wiring-generator','electronics','architect113'),rel
    dest=frozen/rel
    if dest.exists():return
    text=file.read_text()
    if rel.as_posix()=='wiring-generator/model.mjs':
        line="import {builderURL} from '../les-paul-kits/config.mjs?build=sentinel77a-c1';"
        assert line in text
        text=text.replace(line,"function builderURL(){throw Error('Use the public kit builder.');}")
    dest.parent.mkdir(exist_ok=True,parents=True)
    dest.write_text(text)
    for dep in re.findall(r"""from\s*['"](\.[^'"?]+)""",text):
        pin((file.parent/dep).resolve())
for part in ('model','render','build-guide'):
    pin(root/f'wiring-generator/{part}.mjs')
pin(root/'architect113/contract.mjs')
for name in ('reference.mjs','graph.mjs','guide.mjs','guide.css','stage.mjs'):
    copy(name,'initiation/v1/'+name)
bench='admin/artificer/bench.mjs'
station='admin/artificer/station.mjs'
paper='admin/artificer/paper.mjs'
for f in ('coverage.mjs','tickets.mjs'):copy(f,'admin/artificer/'+f)
tag='mastercraft2-1'
for pattern in ('bench.mjs?build=','paper.css?v='):
    edit('admin/artificer/index.html',pattern+'masterwork-1b31907e42c6586b',pattern+tag)
edit(bench,'station.mjs?v=masterwork-1b31907e42c6586b','station.mjs?v='+tag)
edit(bench,'let revision=0,verified=false;',"""let revision=0,verified=false,latestUnit='',latestSet='';
 function shortcut(id,collection,label){
  const entry=collection.find(x=>x.id===id&&!x.linked);
  if(!entry)return;
  content.append(button(label+' · '+short(id),async()=>{certificate=entry;show('Certificates & Labels');}));
 }""")
edit(bench,'function bench(){',"""function bench(){
  shortcut(latestUnit,snapshot.units.filter(u=>!u.setId&&u.quality==='accepted'),'Latest QC card & label');""")
edit(bench,"status.textContent='Recorded '+saved.entered","latestUnit=saved.unit;status.textContent='Recorded '+saved.entered")
edit(bench,'function matching(){',"""function matching(){
  shortcut(latestSet,snapshot.sets.filter(s=>s.state==='allocated'),'Matched set card & labels');""")
edit(bench,"await write('set',{component,units:[...selection].sort(),bp:bp()});", """const chosen=[...selection].sort();
   const saved=await write('set',{component,units:chosen,bp:bp()});
   if(!saved)return;
   latestSet=saved.id;""")
between(paper,'export const wiring=', 'export const day=',"""import {wiring,bleed,caps,requireCircuit} from '../../initiation/v1/reference.mjs';
import {componentTicket,installationTicket} from './tickets.mjs';
export {wiring,bleed,caps};
""")
between(paper,'function requireCircuit(', 'const mark=',"""export async function diagram(c){
 const [{createGraph},{drawCircuit}]=await Promise.all([import('../../initiation/v1/graph.mjs'),import('../../initiation/v1/wiring-generator/render.mjs')]);
 const result=createGraph(c);
 return {...result,svg:drawCircuit(result.circuit,{exporting:true,mode:'build'})};
}
""")
edit(paper,"box.append(labels);return box;","box.append(labels);componentTicket(box,p);return box;")
edit(paper,"function harnessCard(r){","function harnessCard(r,links=[]){")
edit(paper," return end(box,'Tested at the bench", """ if(r.order){
  const bags=links.filter(x=>x.order===r.order&&x.line===r.line&&x.slot===r.slot)
   .flatMap(x=>x.proof.members.map(m=>tag(m.unit)+' · '+m.entered+' '+m.symbol));
  line(box,'Order position','Line '+r.line+' / Harness '+r.slot);
  if(bags.length)box.append(mark('div','Linked bag readings  /  '+bags.join('   •   '),'mw-fine'));
 }
 installationTicket(box,r.circuit,r.serial);
 return end(box,'Tested at the bench""")
edit(paper,'spec(map,c);map.append(img);','spec(map,c);map.append(img);installationTicket(map,c,serial);')
edit(station,"from './paper.mjs?v=masterwork-1b31907e42c6586b';",
    "from './paper.mjs?v="+tag+"';\nimport {coverage,passing} from './coverage.mjs';\nimport {packLabels} from './tickets.mjs';")
between(station,' function packet(', ' function assignment(', (src/'packet.js.txt').read_text())
edit(station,"function history(list,box,out){","function history(list,box,out,order=null){")
edit(station,'if(!previous&&r.pass){','if(!previous&&passing(r)){')
edit(station,"if(latest?.id!==r.id)","""if(order){
       const fresh=await request('order',{order:order.id});
       if(fresh.version!==order.version||JSON.stringify(fresh.records)!==JSON.stringify(order.records))
        throw Error('Order links changed. Reopen this order.');
      }
      if(latest?.id!==r.id)""")
edit(station,'[harnessCard(r)],current','[harnessCard(r,list.filter(x=>x.kind===\'link\'))],current')
edit(station,"history(order.records,records,out);","""const past=node('details');past.append(node('summary','Saved QC cards & test history ('+order.records.length+')'));
  records.append(past);history(order.records,past,out,order);
  if(focus?.pass)past.open=true;""")
edit(station,"records.append(heading('Order records'));","records.append(heading(order.reference+' · '+order.status));")
edit(station,'line=item.line;slot=position||1;target=\'\';await draw(active);',"""line=item.line;slot=position||1;target='';const place=active;await draw(place);
     if(place.isConnected)place.querySelector('[aria-label="Order line"]')?.focus();""")
edit(station,'if(where.isConnected&&where.contains(print))window.print();',"""if(where.isConnected&&where.contains(print)&&nodes.every(page=>page.parentNode===where)){
     where.classList.add('mc-verified');
     try{window.print()}finally{where.classList.remove('mc-verified')}
    }""")
edit(station,'if(verify)await verify();\n    await Promise.all', 'await Promise.all')
edit(station,'if(where.isConnected&&where.contains(print)', 'if(verify)await verify();\n    if(where.isConnected&&where.contains(print)')
edit(station,'if(record.pass)present','if(passing(record))present')
edit(station,'if(!box.isConnected)return;\n  search.value=order.reference;',"""if(!box.isConnected)return;
  search.value=order.reference;ref=order.id;""")
with (root/'admin/artificer/paper.css').open('a') as file:file.write((src/'bench.css').read_text())
# Keep QUARTERMASTER read-only with respect to measurements.
qm='admin/quartermaster/'
for path,dep,old in [('index.html','history-entry','vanguard1'),('history-entry.mjs','entry','transcendence1'),
 ('history-entry.mjs','workshop','transcendence1'),('entry.mjs','production','transcendence1'),
 ('entry.mjs','workshop','transcendence1'),('production.mjs','workshop','transcendence1')]:
    edit(qm+path,'./'+dep+'.mjs?build='+old,'./'+dep+'.mjs?build='+tag)
edit(qm+'entry.mjs',"section('Saved order pick list',", """const bench=element('a','Workshop QC & parcel inserts ↗');
      bench.href='/admin/artificer/?order='+encodeURIComponent(orderId)+'#order-and-harness';evidence.append(bench);
      section('Saved order pick list',""")
edit(qm+'workshop.mjs','const rpc = {',"""import {coverage} from '../artificer/coverage.mjs';
const rpc = {
  qc: ['POST','masterwork_bench'],""")
edit(qm+'workshop.mjs','return boundedJSON(response,96000,{signal});',"return boundedJSON(response,operation==='qc'?1600000:96000,{signal});")
edit(qm+'workshop.mjs',"    const qc=el('a','Workshop QC, bag labels & harness tests ↗');","""    const qc=el('a','Workshop QC, bag labels & harness tests ↗');
    const note=el('p','Checking workshop records…');note.setAttribute('role','status');
    view.append(note);
    void call('qc',{p_action:'order',p_data:{order:orderId}}).then(order=>{
      if(!note.isConnected||stop.signal.aborted)return;
      if(order.id!==orderId||order.reference!==o.reference)throw Error();
      const plan=coverage(order);
      note.textContent=plan.summary+(plan.available?' · Paperwork available':plan.missing||plan.retest?' · Hold harness paperwork':'');
      if(plan.available)qc.textContent='Review QC cards & print parcel inserts ↗';
    }).catch(()=>{if(note.isConnected)note.textContent='Workshop records unavailable. Check ARTIFICER before packing.';});""")
edit(qm+'history-entry.mjs',"if(route.route==='historical'){", """if(['historical','recorded'].includes(route.route))nav.append(link('QC history & parcel inserts','/admin/artificer/?order='+id+'#order-and-harness'));
  if(route.route==='historical'){""")
edit('initiation/index.html','</head>','<link rel="stylesheet" href="/initiation/v1/guide.css"></head>')
between('initiation/index.html','<div class="hub-wrap">','</main>',(src/'guide.html').read_text())
done=inventory()
assert not start.keys()-done.keys()
changed=sorted(f for f in done if done[f]!=start.get(f))
if (src/'changed.txt').is_file():
    assert changed==(src/'changed.txt').read_text().splitlines()
else:
    Path('changed.txt').write_text(''.join(f+'\n' for f in changed))
print('MASTERCRAFT',len(changed),'paths changed,',len(done),'total')
