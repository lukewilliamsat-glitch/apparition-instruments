import {publicBackendConfig as config} from '../backend/public-config.mjs';
export function createVaultRepository(auth,request=fetch){
 const pending=new Set();let locked=false;
 async function call(path,options={}){if(locked)throw Error('Admin session ended');const c=new AbortController();pending.add(c);try{const token=await auth.accessToken();const r=await request(config.url+path,{...options,headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,...options.headers},cache:'no-store',credentials:'omit',signal:c.signal});if(!r.ok){let e;try{e=await r.json();}catch{}const error=Error(e?.code==='40001'?'Changed elsewhere. Reload before saving.':e?.error||e?.message||'Private archive request failed');error.status=r.status;throw error;}return r;}finally{pending.delete(c);}}
 const rpc=async(name,body)=>{const r=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.json();};
 return {read:id=>rpc('specimen115b_read',{p_id:id||null}),write:(action,data)=>rpc('specimen115b_write',{p_action:action,p_data:data,p_request:crypto.randomUUID()}),
 async upload(id,kind,file){return (await call('/functions/v1/specimen-vault-upload',{method:'POST',headers:{'Content-Type':'application/octet-stream','x-specimen-id':id,'x-specimen-kind':kind},body:file})).json();},
 async blob(path){return(await call('/storage/v1/object/authenticated/specimen-vault-private/'+path.split('/').map(encodeURIComponent).join('/'))).blob();},
 lock(){locked=true;for(const c of pending)c.abort();pending.clear();}};
}
