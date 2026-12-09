import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const file=resolve(root,'admin/orders/app.mjs');
let s=await readFile(file,'utf8');
const start=s.indexOf(' financeLoad.addEventListener(\'click\',async()=>{');
const end=s.indexOf(" document.addEventListener('admin:conceal'",start);
if(start<0||end<0)throw Error('Financial loader seam changed.');
s=s.slice(0,start)+` financeLoad.textContent='Retry financial summaries';
 financeLoad.addEventListener('click',()=>{summaryLoader.invalidate();void summaryLoader.load(financialRows.map(o=>o.id));});
`+s.slice(end);
s="import {createSummaryLoader,summaryState} from './summary-loader.mjs?build=marketplace116c';\n"+s;
s=s.replace("let financeFilter=null,financeLoad=null,financeMessage=null;",`let financeFilter=null,financeLoad=null,financeMessage=null;
const summaryLoader=createSummaryLoader({
 read:()=>createFinancialRepository(),
 onStatus:message=>{if(financeMessage)financeMessage.textContent=message;},
 onRows:(ids,records,complete)=>{
  const byId=new Map(records.map(row=>[row.orderId,financeSummary(row.document,row.orderBasisMatches)]));
  for(const id of ids)orderFinancials.set(id,byId.get(id)||{status:complete?'Not recorded':'Requires attention'});
  render();
 }
});`);
s=s.replace("['All orders','Complete','Estimated','Needs review','Not recorded','Not checked']","['All orders','Complete','Estimated','Incomplete','Requires attention','Not recorded']");
s=s.replace("Financial summaries are private and load on request.","Financial summaries load automatically for matching orders.");
s=s.replace("financeEpoch++;financeRequest?.dispose();","financeEpoch++;summaryLoader.dispose();financeRequest?.dispose();");
s=s.replace("  financialRows=rows;","  financialRows=rows;\n  queueMicrotask(()=>void summaryLoader.load(financialRows.map(o=>o.id)));");
s=s.replace("(orderFinancials.get(o.id)?.status||'Not checked')","summaryState(orderFinancials.get(o.id))");
s=s.replace("summary?.status||'Not checked'","summary?summaryState(summary):'Loading financials…'");
s=s.replace("else cell.textContent='Not checked'","else cell.textContent='Financial summary unavailable'");
s=s.replace('[records,aftercare,aftercareUnavailable]=[orders,care,unavailable];','[records,aftercare,aftercareUnavailable]=[orders,care,unavailable];summaryLoader.invalidate();');
await writeFile(file,s);
await copyFile(new URL('./summary-loader.mjs',import.meta.url),resolve(root,'admin/orders/summary-loader.mjs'));
const index=resolve(root,'admin/orders/index.html');let html=await readFile(index,'utf8');
html=html.replace(/data-admin-entry="\.\/app\.mjs\?build=[^"]+"/,'data-admin-entry="./app.mjs?build=marketplace116c"');
await writeFile(index,html);
