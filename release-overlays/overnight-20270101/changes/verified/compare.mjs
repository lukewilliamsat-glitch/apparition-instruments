import {preset,encode,partAllowed} from '../circuit-forge/iv/model.mjs';
import {label} from './measurement.mjs';
import {esc} from '../lab/ui.mjs';
// Only the part values enter a study. No certificate reference is in the URL.
export function examples(data){
 const parts={c:'cap',t:'tonePot',v:'volPot'},rows=[];
 for(const r of data.readings){
  const field=parts[r.key[0]];
  if(!field||!partAllowed(field,r.nominal/1000)||!partAllowed(field,r.value/1000)||r.value===r.nominal)continue;
  const a={...preset('generic'),[field]:r.nominal/1000};
  if(field==='cap'||field==='tonePot')a.tone=5;
  const b={...a,[field]:r.value/1000};
  const link=encode({a,b,tuning:'standard',side:1});
  rows.push([label(r.key,data.category),link])
 }
 return rows
}
export function links(data){
 const rows=examples(data);
 if(!rows.length)return '';
 return `<section class="box rule"><h3>What difference does the reading make?</h3><p>Compare nominal A with measured B, one part at a time, on the same example humbucker. Tone controls start at 5 for tone parts. These are modelled examples. The link carries the values without the certificate reference.</p><div class="actions">${rows.map(([name,hash])=>`<a class="btn" href="/lab/response/${hash}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a>`).join('')}</div></section>`
}
