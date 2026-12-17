import {readFileSync,writeFileSync} from 'node:fs';
function patch(name,...pairs){
 const path='static/admin/'+name;
 let s=readFileSync(path,'utf8');
 for(const [from,to] of pairs){
  if(s.split(from).length!==2)throw Error('Unexpected parent in '+name+' near '+from.slice(0,40));
  s=s.replace(from,()=>to);
 }
 writeFileSync(path,s);
}
patch('omniscience/watchtower-repository.mjs',
 ["if(cursor?.legacy)return original.orders(range,cursor,signal);",`if(cursor?.legacy){
   const saved=await original.orders(range,cursor,signal);
   return {...saved,next:saved.next&&{...saved.next,legacy:true},rows:saved.rows.map(row=>({...row,currentEvidence:{kind:'unavailable'}}))};
  }`],
 ["kind:r.classifiedTest?'test excluded':r.kind,",`kind:r.classifiedTest?'test excluded':r.archived?'archived':r.kind,
    excluded:r.classifiedTest===true||r.archived===true,
    adStatus:r.advertisingEvidence?.status,adPolicy:r.advertisingEvidence?.calculationPolicy,`],
 ['acquisition:r.acquisition,','acquisition:r.classifiedTest||r.archived?null:r.acquisition,'],
 ['contribution:r.classifiedTest?null:', 'contribution:r.classifiedTest||r.archived?null:'],
 ['return {...original,orders,aggregate};',"return {...original,orders,aggregate,exceptions:signal=>rpc('nexus_exceptions',{},signal)};"]);
patch('overview/index.html',['overview.mjs?build=commandB','overview.mjs?build=singularity1']);
patch('omniscience/index.html',['entry.mjs?build=nexus-b1-integrity','entry.mjs?build=singularity1']);
patch('omniscience/entry.mjs',['watchtower-repository.mjs?build=nexus-b1-integrity','watchtower-repository.mjs?build=singularity1']);
patch('overview.mjs',
 ["'./omniscience/repository.mjs'", "'./omniscience/watchtower-repository.mjs?build=singularity1'"],
 ["sales:(signal,range)=>", "exceptions:financial.exceptions,\n  sales:(signal,range)=>"],
 [" const history=link('All workshop activity',activity);",` const settings='/admin/marketplace/#settings',inventory='/admin/ironclad/?view=inventory';
 const checks=node('div');
 queue.append(checks);
 Promise.resolve().then(()=>load.exceptions(life.signal)).then(({jobs,pools})=>{
  if(life.signal.aborted)return;
  if(!Array.isArray(jobs)||jobs.length!==6||new Set(jobs.map(j=>j.operation)).size!==6||
    jobs.some(j=>typeof j.operation!=='string'||typeof j.state!=='string'||!Number.isSafeInteger(j.pending)||j.pending<0)||
    [pools?.balance,pools?.cost].some(x=>!Number.isSafeInteger(x)||x<0))throw Error();
  const flagged=jobs.filter(j=>j.state!=='current'||j.pending);
  checks.append(link('Marketplace jobs · '+jobs.filter(j=>j.state==='current').length+' of 6 current',settings,flagged.length?'alert':'pulse'));
  for(const j of flagged)checks.append(link(j.operation+' · '+j.state+(j.pending?' · '+j.pending+' awaiting confirmation':''),settings,'alert'));
  if(pools.balance)checks.append(link('Stock balances to review · '+pools.balance,inventory,'layers'));
  if(pools.cost)checks.append(link('Incomplete acquisition costs · '+pools.cost,'/admin/ironclad/?view=purchases','file'));
 }).catch(()=>{if(!life.signal.aborted)checks.replaceChildren(link('Operational checks unavailable',settings,'alert'))});
 const history=link('All workshop activity',activity);`],
 ["const stats=report(data.rows),count=stats.detail.length,verified=stats.totals.reduce((sum,g)=>sum+g.recorded,0);",`if(data.rows.some(row=>!row.currentEvidence||row.currentEvidence.kind==='unavailable'&&row.currentEvidence.excluded==null))
    return reset('Current evidence unavailable');
   const rows=data.rows.filter(r=>!r.currentEvidence.excluded);
   const stats=report(rows),count=stats.detail.length;
   const flagged=rows.filter(r=>!['complete','estimated'].includes(r.currentEvidence.kind));
   const estimated=rows.filter(r=>r.currentEvidence.kind==='estimated').length;`],
 ["node('strong',count-verified,'cp-number'),node('small',label+' · Incomplete evidence'));",`node('strong',flagged.length,'cp-number'),node('small',label+' · '+estimated+' estimated separately'));
   if(flagged.length){
    const details=node('details');
    details.append(node('summary','Review orders'));
    for(const row of flagged){
     const e=row.currentEvidence;
     const reason=e.adPolicy==='hold'?'Advertising conflict':e.adStatus==='not-applicable'&&row.channel==='EBAY'?'Review fees':e.kind;
     details.append(link((row.reference||'Order')+' · '+reason,'/admin/orders/?id='+encodeURIComponent(row.id),'file'));
    }
    review.append(details);
   }`],
 ['for(const row of data.rows)if(row.currency===g.currency)','for(const row of rows)if(row.currency===g.currency)'],
 ['const earlier=report(prev.rows).totals;',`if(prev.rows.some(r=>r.currentEvidence?.excluded==null))return;
    const earlier=report(prev.rows.filter(r=>!r.currentEvidence.excluded)).totals;`]);
