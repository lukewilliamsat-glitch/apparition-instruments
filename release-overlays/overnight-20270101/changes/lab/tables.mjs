import {esc} from './ui.mjs';
export const cells=values=>values.map(v=>`<td>${esc(v)}</td>`).join('');
export const table=(heads,rows,name)=>`<div class="scroll" tabindex="0" role="region" aria-label="${esc(name)}"><table><caption>${esc(name)}</caption><thead><tr>${heads.map(v=>`<th scope="col">${esc(v)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${esc(row[0])}</th>${cells(row.slice(1))}</tr>`).join('')}</tbody></table></div>`;
export function csv(rows){
 return '\ufeff'+rows.map(row=>row.map(v=>'"'+(typeof v==='string'&&/^\s*[+@=-]/.test(v)?"'":'')+String(v??'').replaceAll('"','""').replace(/[\n\r]+/g,' ')+'"').join(',')).join('\r\n')+'\r\n'
}
