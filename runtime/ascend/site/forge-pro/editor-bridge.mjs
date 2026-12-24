import {projectFromCircuit,normaliseProject} from '../electronics/state/project.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {canonical} from './domain.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {deploymentPath} from '../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
export function mountProfessionalBridge(root,{getCircuit,getProject=()=>null,session=globalThis.sessionStorage,navigate=url=>location.assign(url),verifyUser=async()=>{const {customerAuth}=await import('../account/client.mjs?build=afbac1358e782b588d222960eebb03f170a026bb');const {data,error}=await customerAuth.getUser();if(error||!data?.user?.email_confirmed_at||data.user.is_anonymous)throw Error('Sign in to your customer account before returning a private design. Your editor work remains here.');return data.user;}}={}){
 const doc=root.ownerDocument,e=(tag,text)=>{const n=doc.createElement(tag);n.textContent=text;return n;},section=e('details',''),summary=e('summary','Forge Pro Preview / Projects'),copy=e('p','Keep Free design and local saves as they are, or explicitly send this design to a private instrument project library. Professional project tools are available during development to confirmed signed-in accounts through Forge Pro Preview. Preview availability may change; no billing is offered here.'),status=e('p','');status.setAttribute('role','status');let context=null;
 try{const candidate=JSON.parse(session.getItem('apparition.forge-pro.editor')||'null');session.removeItem('apparition.forge-pro.editor');if(candidate?.project_id&&candidate?.owner_id&&canonical(normaliseProject(candidate.local).electronics)===canonical(projectFromCircuit(getCircuit()).electronics))context=candidate;}catch{}
 const link=e('a','Open Projects');link.href=deploymentPath('/circuit-forge/projects/');const send=e('button',context?'Return design to cloud project':'Send current design to Projects');send.type='button';
 send.addEventListener('click',async()=>{send.disabled=true;try{const local=projectFromCircuit(getCircuit(),getProject()||{});if(context){const user=await verifyUser();if(user.id!==context.owner_id)throw Error('This editor session belongs to another account. Save locally or create your own project.');session.setItem('apparition.forge-pro.pending',JSON.stringify({...context,local}));navigate(deploymentPath('/circuit-forge/projects/?project='+encodeURIComponent(context.project_id)));}else{session.setItem('apparition.forge-pro.import',JSON.stringify({id:globalThis.crypto.randomUUID(),local}));navigate(deploymentPath('/circuit-forge/projects/'));}status.textContent='Design transferred locally. A cloud save still requires your explicit action.';}catch(error){status.textContent=error.message;}finally{send.disabled=false;}});
 const entry=e('p','');entry.setAttribute('data-forge-pro-preview-entry','forge');const previewLink=e('a','Forge Pro Preview / Projects');previewLink.href=deploymentPath('/circuit-forge/projects/');entry.append(previewLink,e('span',' · Private professional workflow tools during development. Sign in or create an account to try the preview.'));(doc.getElementById('forge-workflow')||root).append(entry);
 // A private revision is an explicit save, independent of browser projects.
 if(doc.defaultView?.MutationObserver){
  let target=context;
  function saveButton(){
   const save=e('button','Save to my guitars');save.type='button';save.dataset.saveGuitar='';
   save.addEventListener('click',async()=>{
    save.disabled=true;status.textContent='';
    try{
     if(!doc.getElementById('guitar-editor-css')){
      const sheet=doc.createElement('link');sheet.id='guitar-editor-css';sheet.rel='stylesheet';sheet.href=deploymentPath('/account/workshop.css?v=sf3');doc.head.append(sheet);
     }
     const {saveFromForge}=await import('./guitar-editor.mjs?v=sf3');
     await saveFromForge(projectFromCircuit(getCircuit()),target,p=>{
      target={project_id:p.id,owner_id:p.owner_id,version:p.version};
     });
    }catch{status.textContent='Unable to open your collection. The current circuit remains in the editor.';}
    finally{save.disabled=false;}
   });
   return save;
  }
  root.prepend(saveButton());
  const insert=()=>{const slot=doc.getElementById('sf-save-instrument');if(!slot)return false;slot.replaceChildren(saveButton());return true;};
  if(!insert()){
   const watch=new doc.defaultView.MutationObserver(()=>{if(insert())watch.disconnect();});
   watch.observe(doc.body,{childList:true,subtree:true});
  }
 }
 section.append(summary,copy,link,send,status);root.append(section);return {context,send,section,status};
}
