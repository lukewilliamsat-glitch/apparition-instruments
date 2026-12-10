import {specLabels,formatKitPrice} from './config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {eligibleProduct} from '../products/model.mjs?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb';

import {deploymentPath} from '../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

export function mountHarnessComparison(before,{catalogue}){
 const doc=before.ownerDocument;
 const el=(tag,text)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 const section=el('details');section.className='harness-comparison';
 const baselineButton=el('button','Save current configuration as reference');
 baselineButton.className='button';baselineButton.type='button';
 const status=el('p');status.setAttribute('role','status');
 const comparison=el('div'),products=el('ul'),parts=el('details');
 parts.append(el('summary','Shop parts in this configuration'),products);
 section.append(el('summary','Compare harness configurations'),
  el('p','Save one configuration, then change the builder options to compare wiring, components, availability and price. Check guitar fitment for both configurations.'),
  baselineButton,status,comparison);
 before.after(section,parts);parts.className='harness-comparison';
 let current,baseline;
 function comparisonRows(result){
  return new Map([
   ['Price',formatKitPrice(result.pricing.total)],
   ['Availability',result.availability.status==='available'?'Available':'Check builder availability'],
   ...Object.entries(result.specification).filter(([key])=>key!=='model').map(([key,value])=>[specLabels[key],value])
  ]);
 }
 function show(){
  comparison.replaceChildren();
  if(!baseline||!current)return;
  const table=el('table'),header=el('thead'),head=el('tr'),body=el('tbody');
  for(const title of ['Specification','Saved reference','Current configuration']){
   const cell=el('th',title);cell.scope='col';head.append(cell);
  }
  header.append(head);table.append(el('caption','Les Paul harness comparison'),header,body);
  const reference=comparisonRows(baseline),active=comparisonRows(current);
  for(const [label,value] of reference){
   const row=el('tr'),key=el('th',label);key.scope='row';
   row.append(key,el('td',value),el('td',active.get(label)||'Unavailable'));
   if(value!==active.get(label))row.dataset.difference='';
   body.append(row);
  }
  comparison.append(table);
 }
 baselineButton.addEventListener('click',()=>{
  if(!current)return;
  baseline=current;status.textContent='Reference saved. Change one or more builder options to compare.';
  baselineButton.textContent='Replace saved reference';show();
 });
 return result=>{
  current=result;
  const selected=new Set(result.components.filter(part=>part.supplied).map(part=>part.componentId));
  const visible=catalogue().filter(item=>selected.has(item.id)&&eligibleProduct(item));
  products.replaceChildren();
  for(const product of visible){
   const li=el('li'),link=el('a',product.name);
   link.href=deploymentPath('/products/?id='+encodeURIComponent(product.id));li.append(link);products.append(li);
  }
  parts.hidden=!visible.length;
  show();
 };
}
