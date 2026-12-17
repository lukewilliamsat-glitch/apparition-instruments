import {readFileSync,writeFileSync} from 'node:fs';
const root='static/admin/marketplace/';
function replace(file,a,b){
 const s=readFileSync(root+file,'utf8');if(s.split(a).length!==2)throw Error('Unexpected baseline '+file);
 writeFileSync(root+file,s.replace(a,b));
}
replace('index.html','workspace.mjs?build=nexus-capture-coverage','workspace.mjs?build=finality-1');
replace('workspace.mjs',"content.append(group(button('Review privacy cases'",`content.append(group(button('Authorise eBay updates',()=>work(async()=>{
     if(!window.confirm('Request eBay permission to update listing quantities and submit tracked dispatches? Each automation still needs its own switch.'))return;
     const {url}=await call('connect',{outbound:true});window.location.assign(url);
    }),busy||!settingsState.configured),button('Review privacy cases'`);
replace('workspace.mjs',"const toggle=checkbox('Enable '+row.operation",`const external=['Dispatch','Listing stock'].includes(row.operation);
   const toggle=checkbox('Enable '+row.operation`);
replace('workspace.mjs','if(v&&row.canAuthorize&&!row.canEnable){',`if(v&&external){
    const question=row.operation==='Dispatch'?'Send confirmed tracked shipments to eBay automatically?':'Update eBay quantities from shared stock without reservations? A pair counts as two units. Simultaneous sales can oversell.';
    if(!window.confirm(question)){render();return;}void saveSetting(row,{enabled:true,providerWrite:true});return;
   }if(v&&row.canAuthorize&&!row.canEnable){`);
replace('workspace.mjs','revision:row.revision,...change','revision:row.revision,...(row.enabled&&[\'Listing stock\',\'Dispatch\'].includes(row.operation)?{providerWrite:true}:{}),...change');
replace('workspace.mjs',"row.canAuthorize?'Ready — enable to authorise once'", "row.canAuthorize?external?'Authorise eBay updates, then enable':'Ready — enable to authorise once'");
