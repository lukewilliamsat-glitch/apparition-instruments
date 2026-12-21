// Use the full transaction timestamp. Distinct movements can share a millisecond.
export function buildTrace(build,rows){
 const out=build?.output;
 if(!out||!Array.isArray(rows)||!Number.isFinite(Date.parse(build.builtAt))||build.historical||
   ![out.before,out.after,build.quantity].every(Number.isSafeInteger)||out.after-out.before!==build.quantity||build.quantity<=0)return null;
 const matches=rows.filter(m=>m.component_id===out.id&&m.kind==='manufacture_output'&&m.created_at===build.builtAt&&
  m.previous===out.before&&m.resulting===out.after&&m.delta===build.quantity);
 if(matches.length!==1)return null;
 const i=rows.indexOf(matches[0]);
 const adjacent=(m,before)=>{
  if(!m||m.component_id!==out.id||m.kind!=='upstream'||!m.delta||
   ![m.previous,m.delta,m.resulting].every(Number.isSafeInteger)||m.previous+m.delta!==m.resulting)return null;
  const distance=(Date.parse(m.created_at)-Date.parse(build.builtAt))*(before?-1:1);
  if(!(distance>0&&distance<=15*60*1000)||(before?m.resulting!==out.before:m.previous!==out.after))return null;
  return m;
 };
 return {before:adjacent(rows[i+1],true),after:adjacent(rows[i-1],false)};
}
