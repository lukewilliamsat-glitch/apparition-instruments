import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const src='runtime/masterwork/',root='static/admin/',read=p=>fs.readFileSync(p,'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const manifest={};
function put(path,body){fs.writeFileSync(root+path,body);manifest['admin/'+path]=hash(body)}
function edit(s,k,v){assert.equal(s.split(k).length,2,k);return s.replace(k,()=>v)}
const names=['diagram-only.mjs','station.mjs','paper.mjs','paper.css'];
const rev='masterwork-'+hash(['build.mjs',...names,'promotions.mjs'].map(f=>read(src+f)).join('\n')).slice(0,16);
for(const name of names)put('artificer/'+name,read(src+name).replace('./paper.mjs','./paper.mjs?v='+rev));
let page=read(root+'artificer/index.html');
const adapters={scopes:{'/wiring-generator/':{'/les-paul-kits/config.mjs?build=sentinel77a-c1':'./diagram-only.mjs?v='+rev}}};
page=edit(page,'<script type="module"', '<script type="importmap">'+JSON.stringify(adapters)+'</script>\n<script type="module"');
page=edit(page,'</head>','<link rel="stylesheet" href="./paper.css?v='+rev+'">\n</head>');
put('artificer/index.html',page.replaceAll('artificer120',rev));
let matching=read(root+'artificer/matching.mjs');
matching=edit(matching,' const [whole,'," if(!/^\\d+(?:\\.\\d+)?$/.test(String(value)))throw Error('Enter a decimal value.');\n const [whole,");
matching=edit(matching,'if(unit.quality','if(unit.linked||unit.quality');
put('artificer/matching.mjs',matching);
let app=read(root+'artificer/bench.mjs').replace("matching.mjs?build=artificer120","matching.mjs?build="+rev);
app=edit(app,'const sections=',"import {station} from './station.mjs?v="+rev+"';\nconst sections=");
app=edit(app,"'Certificates & Labels'];","'Certificates & Labels','Order & harness'];");
app=edit(app,'async function call(action,data={})',"async function call(action,data={},rpc='artificer120_admin')");
app=edit(app,"'/rest/v1/rpc/artificer120_admin'","'/rest/v1/rpc/'+rpc");
app=edit(app,'return boundedJSON(response,300000','return boundedJSON(response,1600000');
app=edit(app,'async function write(action,data)',"async function write(action,data,rpc)");
app=edit(app,'call(action,{...data,request})','call(action,{...data,request},rpc)');
app=edit(app," const refresh=async()=>{\n  snapshot=await call('register',{component,batch:batch||null,quality});",[
 " const request=(a,d)=>call(a,d,'masterwork_bench');",
 " const desk=station({node,button,field,form,input,select,request,save:async(a,d)=>{",
 "  const result=await write(a,d,'masterwork_bench');",
 "  if(result?.proof){markUsed(result.proof.members.map(x=>x.unit));recommendation=[];selection.clear()}",
 "  return result;",
 " },params,status,snapshot:()=>snapshot,go:show});",
 " function markUsed(ids){const used=new Set(ids);",
 "  for(const u of snapshot.units)if(used.has(u.id))u.linked=true;",
 "  for(const s of snapshot.sets)if(s.basis.members.some(m=>used.has(m.unit)))s.linked=true;",
 " }",
 " let revision=0,verified=false;",
 " const refresh=async()=>{",
 "  const ticket=++revision;",
 "  const loaded=await call('register',{component,batch:batch||null,quality});",
 "  const ids=[...new Set([...loaded.units.map(u=>u.id),...loaded.sets.flatMap(s=>s.basis.members.map(m=>m.unit))])];",
 "  const linked=ids.length?await request('used',{units:ids}).catch(()=>null):[];",
 "  if(ticket!==revision||stop.signal.aborted)return;",
 "  snapshot=loaded;verified=Array.isArray(linked);markUsed(linked||[]);selection.clear();recommendation=[];"
].join('\n'));
app=edit(app," const grid=node('div','',{className:'controls'});",[
 " if(!verified){content.append(node('p','Order links unavailable. Refresh before matching.'));return}",
 " const grid=node('div','',{className:'controls'});",
 " const proposals=node('div','',{className:'mw-matches'});",
 " function spread(set){const values=set.map(x=>Number(x.canonical));return amount((Math.max(...values)-Math.min(...values))*100/Math.min(...values))+'% spread'}"
].join('\n'));
app=edit(app,'threshold=tolerance.value;recommendation=[];', "threshold=tolerance.value;recommendation=[];proposals.replaceChildren();");
app=edit(app,'content.append(grid);','content.append(grid,proposals);');
app=edit(app,"content.append(node('p',recommendation","proposals.append(node('p',recommendation");
app=edit(app,"content.append(button('Select best individual match',","proposals.append(button('Select best individual match · '+spread(recommendation.best),");
app=edit(app,"content.append(button('Select '+set.map","proposals.append(button('Select '+spread(set)+' · '+set.map");
app=app.replaceAll("u.quality==='accepted'&&!u.setId","!u.linked&&u.quality==='accepted'&&!u.setId");
app=edit(app,'if(withQc&&unit.quality','if(withQc&&verified&&!unit.linked&&unit.quality');
app=edit(app,"unit.quality==='retired'?'Removed", "unit.linked?'Recorded on an order':unit.quality==='retired'?'Removed");
app=edit(app,"if(!printOnly&&set.state", "if(!printOnly&&verified&&!set.linked&&set.state");
app=edit(app,"row.append(button('Preview set certificate'", "if(set.linked)row.append(node('p','Linked to order · reprint from order history.'));\n   else if(set.state==='allocated')row.append(button('Preview set certificate'");
app=edit(app,"}), button('Preview component certificate'", " }));\n  if(!unit.linked&&!unit.setId&&unit.quality==='accepted')card.append(button('Preview component certificate'");
app=edit(app,'for(const unit of snapshot.units)content.append(button','for(const unit of snapshot.units.filter(x=>!x.linked&&!x.setId&&x.quality===\'accepted\'))content.append(button');
const start=app.indexOf(' function sheet(entry)'),finish=app.indexOf(' function render(){',start);assert(start>0&&finish>start);
app=app.slice(0,start)+" function sheet(entry){void desk.certificate(content,entry).catch(report)}\n"+app.slice(finish);
app=edit(app,"if(!['Measurement Bench','Certificates & Labels'].includes(section))",[
 "if(section==='Order & harness'){const place=node('div','',{className:'mw-desk'});content.append(place);void desk.draw(place).catch(report);return}",
 "  if(!verified)content.append(node('p','Order trace unavailable. Refresh to resume matching and QC edits.'));",
 "  if(!['Measurement Bench','Certificates & Labels'].includes(section))"
].join('\n'));
app=edit(app,'content.append(metrics);',"content.append(metrics,button('Open order & harness bench',async()=>show('Order & harness')));");
app=edit(app,"  if(selection.size!==matchSize)","  if(!verified)throw Error('Refresh to verify these readings.');\n   if(selection.size!==matchSize)");
app=edit(app,'const report=error=>{if(!stop.signal.aborted)status.textContent=',"const report=error=>{if(stop.signal.aborted)return;status.scrollIntoView({block:'nearest'});status.textContent=");
put('artificer/bench.mjs',app);
let w=read(root+'quartermaster/workshop.mjs');
w=edit(w,'    const o=current=result.order;',[
 '    const o=current=result.order;',
 "    const qc=el('a','Workshop QC, bag labels & harness tests ↗');",
 "    qc.href='/admin/artificer/?order='+encodeURIComponent(orderId)+'#order-and-harness';view.append(qc);"
].join('\n'));
put('quartermaster/workshop.mjs',w);
let orders=read(root+'orders/app.mjs');
const flag=" if(isPaidOrder(order)&&order.channel==='WEBSITE'){const invoice=";
orders=edit(orders,flag," if(isPaidOrder(order)){const qc=el('a','Workshop QC','button');qc.href=deploymentPath('/admin/artificer/?order='+encodeURIComponent(order.id)+'#order-and-harness');$('#detail-content').prepend(qc);}\n"+flag);
put('orders/app.mjs',orders);
const prior='herald-5e0122e1b1ae1bca',v='herald-'+rev.slice(-16);
let h=read(root+'herald/entry.mjs').replaceAll(prior,v);
h=edit(h,'const money=',read(src+'promotions.mjs').replaceAll('export function','function')+'\nconst money=');
h=edit(h,'...['+"'planner','traffic','search'].map(k=>api.document(k,s))","...['planner','traffic','search'].map(k=>api.document(k,s)),api.promotions(s)");
h=edit(h,'const [a,b,c,planner,t,q]','const [a,b,c,planner,t,q,promoted]');
h=edit(h,'docs={planner,traffic:t,search:q}', 'docs={planner,traffic:t,search:q,promoted}');
h=edit(h,'body.append(grid(channels,ads)',"body.append(grid(channels,ads),campaignPanel(docs.promoted,range,{panel,p,table,money,pct})");
put('herald/entry.mjs',h);
put('herald/repository.mjs',edit(read(root+'herald/repository.mjs').replaceAll(prior,v),'return {document,',"return {document,promotions:s=>call('rpc/masterwork_promotions',{},s),"));
put('herald/index.html',read(root+'herald/index.html').replaceAll(prior,v));
if(process.argv.includes('--record'))fs.writeFileSync(src+'paths.json',JSON.stringify(manifest,null,2)+'\n');
else assert.deepEqual(manifest,JSON.parse(read(src+'paths.json')));
console.log('MASTERWORK',rev);
