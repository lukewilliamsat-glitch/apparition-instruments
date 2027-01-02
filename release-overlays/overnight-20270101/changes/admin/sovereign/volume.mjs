import {simulate} from './production.mjs';
import {money,btn} from '../../lab/ui.mjs';
import {table,csv} from '../../lab/tables.mjs';
const cols=['Units','Bench hours','Buy now','Parts / unit','Before labour','After labour','Profit / unit','Break-even price','Schedule'];
export function tiers(plan,day){
 const counts=[...new Set([1,10,25,50,100,250,500,1000,plan.qty])].sort((a,b)=>a-b);
 return counts.map(qty=>{
  const sample={...plan,qty,done:0,spent:0,target:0};
  try{
   const result=simulate(sample,day);
   const {complete,time,cash,parts,floor,forecast}=result;
   const amount=n=>money(Math.round(n)),known=f=>complete?f():'—';
   return [qty,+(time.planned/60).toFixed(2),complete?money(cash):'Incomplete',
    known(()=>amount(parts/qty)),known(()=>money(forecast.before)),known(()=>money(forecast.after)),known(()=>amount(forecast.after/qty)),
    known(()=>floor===null?'Unreachable':money(floor)),complete?(result.late?'Review dates':'On time'):'Missing costs']
  }catch{return [qty,'—','—','—','—','—','—','—','Outside planning range']}
 })
}
export const tierCSV=(p,date)=>csv([['Private production comparison',date,'Current unit price',money(p.price)],cols,...tiers(p,date)]);
export function compareBatches(p,day){
 return `<details id="batch-tiers"><summary>Compare batch sizes · 1 to 1,000</summary>
 <p>Compare your applied unit price at different quantities. Each scenario starts with the same supplied parts. Quotes, full packs, minimums and labour are recalculated. The setup and overhead apply once per run.</p>
 ${table(cols,tiers(p,day),'Independent runs · planned pace · profit per unit after labour')}
 <small>Buy now is the cash outlay for new materials. Profit uses only the share consumed. Break-even is the minimum item price for zero batch profit after labour with your delivery charge. Check lead times and quote validity.</small>
 <div class="actions">${btn('tierCSV','Export comparison')}</div></details>`
}
