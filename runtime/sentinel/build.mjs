import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const from=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8');
const files={},dir='admin/marketplace/';
const digest=s=>createHash('sha256').update(s).digest('hex');
const read=name=>fs.readFileSync('static/'+dir+name,'utf8');
function write(name,source){
 files[dir+name]=digest(source);fs.writeFileSync('static/'+dir+name,source);
}
let app=read('workspace.mjs');
function edit(before,after){assert(app.includes(before),before);app=app.replace(before,after)}
edit(' function dashboard(){',` function sentinelStrip(result,checked){
  const line=el('div');line.className='sentinel-strip';
  const summary=el('strong',result.current+' of 6 current'+(result.alerts?' · '+result.alerts+(result.alerts===1?' needs attention':' need attention'):''));
  summary.setAttribute('role','status');
  line.append(summary,el('small','Last checked · '+stamp(checked)),button('Refresh status',()=>work(refresh),busy));
  return line;
 }
 function dashboard(){`);
edit('let privacyRows=null','let overviewAt=null,settingsAt=null;\n let privacyRows=null');
edit('const stamp=value=>value?', 'const stamp=value=>value&&Number.isFinite(Date.parse(value))?');
edit("settingsState=await call('settingsStatus');","settingsState=await call('settingsStatus');settingsAt=new Date().toISOString();");
edit("overview=await call('overview');","try{overview=await call('overview');overviewAt=new Date().toISOString();}catch(error){overview=null;overviewAt=null;throw error;}");
edit("if(!overview&&next!=='Privacy')","if(next==='Overview'||(!overview&&next!=='Privacy'))");
edit('settingsState=actual;','settingsState=actual;settingsAt=new Date().toISOString();overview=null;overviewAt=null;');
edit('settingsState=actual??settingsState??previous;', 'settingsState=actual??settingsState??previous;if(actual)settingsAt=new Date().toISOString();overview=null;overviewAt=null;');
const chunk=app.slice(app.indexOf("  const systems=node('div'"),app.indexOf('  health.append(systems);'));
assert(chunk.length>500&&chunk.length<3200);
edit(chunk,`  const systems=node('div',null,'cp-grid sentinel-jobs');
  const result=sentinelHealth(o);
  health.append(sentinelStrip(result,overviewAt));
  for(const item of result.review){
   const {row,operation,title,detail,tone,failures}=item,tile=box();
   tile.classList.add(tone);tile.dataset.operation=operation;
   tile.append(node('strong',operation),node('span',title,'cp-badge'),node('small',detail));
   if(failures)tile.append(node('small','Consecutive failures · '+failures));
   if(row)tile.append(node('small','Last success · '+stamp(row.last_success)),
     node('small','Next due · '+(row.enabled?stamp(row.next_due):'Disabled')));
   systems.append(tile);
  }
  if(Array.isArray(o?.mappings))health.append(node('small','Product mappings · '+o.mappings.filter(m=>m.active===true).length+' active overrides'));
`);
edit("  const cards=el('div');cards.className='market-automation';",`  const monitoring=sentinelHealth(settingsState);
  content.append(sentinelStrip(monitoring,settingsAt));
  const cards=el('div');cards.className='market-automation';`);
edit("   state.className='market-automation-state';",`   const info=monitoring.review.find(item=>item.operation===row.operation);
   if(info){
    card.dataset.health=info.tone;
    if(row.enabled||info.tone==='amber')state.textContent=info.title+' · '+info.detail;
    if(info.failures)state.append(' · Consecutive failures '+info.failures);
   }
   state.className='market-automation-state';`);
edit("   if(row.last_error)card.append(el('p',row.last_error));","   if(row.last_error&&row.last_error!==info?.detail)card.append(el('p',row.last_error));");
app=from('health.mjs').replaceAll('export const sentinel','const sentinel').replace('export function sentinel','function sentinel')+'\n'+app;
const css=read('market.css')+'\n'+from('health.css');
const version='sentinel-'+digest(app+css).slice(0,16);
const old=read('index.html');
const html=old.replace('workspace.mjs?build=omni1','workspace.mjs?build='+version).replace('market.css?v=1','market.css?v='+version);
assert.equal(html.split(version).length,3);
write('workspace.mjs',app);write('market.css',css);write('index.html',html);
if(process.argv.includes('--record'))fs.writeFileSync(new URL('paths.json',import.meta.url),JSON.stringify(files,null,2)+'\n');
else assert.deepEqual(files,JSON.parse(from('paths.json')));
console.log('SENTINEL Marketplace revision',version);
