// Convert a private Windsor aggregate to a reviewable SQL statement. No API keys here.
import {aggregate} from './promotions.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
function pennies(n){
 assert(Number.isFinite(n)&&n>=0&&Math.abs(n*100-Math.round(n*100))<1e-6,'Expected non-negative GBP');
 return Math.round(n*100);
}
export function fromWindsor(data,from,to){
 assert(Array.isArray(data)&&data.length>0&&data.length<=180);
 const rows=data.map(x=>{
  assert(x.promoted_listings_currency==='GBP'&&typeof x.date==='string'&&x.date>=from&&x.date<=to);
  return {day:x.date,impressions:x.promoted_listings_impressions,clicks:x.promoted_listings_clicks,
   fees_minor:pennies(x.promoted_listings_ad_fees),attributed_minor:pennies(x.promoted_listings_sale_amount),sales:x.promoted_listings_sales};
 });
 const check=aggregate(rows,{from,to});assert(check?.complete,'Missing days or invalid campaign metrics');
 return rows.sort((a,b)=>a.day.localeCompare(b.day));
}
export function prepare(data,from,to){
 const rows=fromWindsor(data,from,to);
 return 'insert into masterwork.promotions(day,impressions,clicks,fees_minor,attributed_minor,sales) values\n'+
  rows.map(x=>"('"+x.day+"',"+[x.impressions,x.clicks,x.fees_minor,x.attributed_minor,x.sales].join(',')+')').join(',\n')+
  '\non conflict(day) do nothing returning day;';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [from,to]=process.argv.slice(2);
 console.log(prepare(JSON.parse(readFileSync(0,'utf8')),from,to));
}
