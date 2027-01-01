import {forecast} from './model.mjs';
import {money,btn} from '../../lab/ui.mjs';
const limit=10000000; // maximum item price accepted by the board, in pence
export function floorPrice(s,target,labour=true){
 if(!Number.isSafeInteger(target)||target<0||target>100000000)throw Error('Check the period target.');
 // With a percentage fee from 0 to 100, a penny increase can add at
 // most a penny of fees. Search the actual rounded forecast in pennies.
 const period=price=>forecast({...s,price,minutes:labour?s.minutes:0}).period;
 if(period(limit)<target)return null;
 let lo=0,hi=limit;
 while(lo<hi){
  const mid=Math.floor((lo+hi)/2);
  if(period(mid)>=target)hi=mid;
  else lo=mid+1
 }
 return lo
}
export function stress(s,target){
 const f=forecast(s),floor=floorPrice(s,target),cashFloor=floorPrice(s,target,false);
 const sensitivity=[...new Set([80,90,100,110,120].map(n=>Math.round(s.price*n/100)))].filter(n=>n<=limit)
  .map(price=>{const v=forecast({...s,price});return {price,cash:v.cash*s.volume-s.overhead,period:v.period}});
 return {floor,cashFloor,cash:f.cash*s.volume-s.overhead,profit:f.period,labour:f.labour*s.volume,
  units:f.net>0?Math.ceil((target+s.overhead)/f.net):null,sensitivity}
}
const priceText=value=>value===null?'Unreachable up to £100,000':money(value);
export function projection(s,target){
 const t=stress(s,target);
 return `<p>At the entered price, ${s.volume} units return <b>${money(t.cash)}</b> before labour and <b>${money(t.profit)}</b> after ${money(t.labour)} labour. Both include period overhead.</p>
 <p>Target of ${money(target)} over the period · ${t.profit>=target?'met with '+money(t.profit-target)+' to spare':'short by '+money(target-t.profit)}.</p>
 <div class="row"><h3>Minimum item price</h3><p>Without labour · ${priceText(t.cashFloor)}<br>Including labour · <b>${priceText(t.floor)}</b></p>
 ${t.floor!==null?btn('useFloor','Try price including labour',t.floor):''}
 <p>${t.units===null?'No positive contribution at this price.':'At this price you need '+t.units.toLocaleString('en-GB')+' units to cover overhead and the target.'}</p></div>
 <p><small>Delivery is charged separately. Fees are rounded per unit. The target uses your figures for this calculation only.</small></p>
 <h3>How price affects the period</h3>
 <table class="sensitivity"><thead><tr><th scope="col">Price</th><th scope="col">Before labour</th><th scope="col">After labour</th></tr></thead>
 <tbody>${t.sensitivity.map(r=>`<tr class="${r.price===s.price?'gold':''}"><th scope="row">${money(r.price)}</th><td>${money(r.cash)}</td><td>${money(r.period)}</td></tr>`).join('')}</tbody></table>`
}
