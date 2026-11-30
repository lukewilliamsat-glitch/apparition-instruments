import {createClient} from 'npm:@supabase/supabase-js@2.80.0';
const url=Deno.env.get('SUPABASE_URL')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const hex=(bytes:ArrayBuffer)=>[...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
const digest=async(data:Uint8Array)=>hex(await crypto.subtle.digest('SHA-256',data));
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'',allowed=origin==='https://apparitioninstruments.co.uk'||/^https:\/\/[a-z0-9-]+\.apparition-instruments\.pages\.dev$/.test(origin);
 const headers={'Content-Type':'application/json','Cache-Control':'no-store',...(allowed?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{}),'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-specimen-id,x-specimen-kind,x-specimen-ticket','Access-Control-Allow-Methods':'POST,OPTIONS'};
 if(req.method==='OPTIONS')return new Response(null,{status:allowed?204:403,headers});
 const fail=(message:string,status=400)=>new Response(JSON.stringify({error:message}),{status,headers});
 if(req.method!=='POST')return fail('POST required',405);
 try{
  let actor:string|null=null,ticket:any=null;
  const capability=req.headers.get('x-specimen-ticket');
  if(capability){
   if(!/^[a-f0-9]{64}$/.test(capability))return fail('Unauthorised',401);
   const result=await admin.rpc('specimen115b_ticket',{p_hash:await digest(new TextEncoder().encode(capability))});
   if(result.error)return fail('Invalid or expired upload ticket',403);ticket=result.data;
  }else{
   const token=req.headers.get('authorization')?.replace(/^Bearer /i,'')||'';
   const user=await admin.auth.getUser(token);if(user.error||!user.data.user)return fail('Admin authentication required',401);actor=user.data.user.id;
   const scoped=createClient(url,anon,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false}});
   const permission=await scoped.rpc('specimen115b_read',{p_id:req.headers.get('x-specimen-id')});
   if(permission.error)return fail('Admin membership required',403);
  }
  const id=ticket?.specimen_id||req.headers.get('x-specimen-id'),kind=ticket?.kind||req.headers.get('x-specimen-kind');
  if(!/^(?:SV-[0-9]{3}|SV-018[AB])$/.test(id||'')||!['model','thumbnail','master','reference','datasheet'].includes(kind))return fail('Invalid specimen/kind');
  const chunks:Uint8Array[]=[];let length=0;const reader=req.body?.getReader();if(!reader)return fail('File required');
  for(;;){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>67108864){await reader.cancel();return fail('Maximum file size is 64 MiB',413);}chunks.push(value);}
  const data=new Uint8Array(length);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}if(!length)return fail('Empty file');
  const sha=await digest(data);if(ticket&&(sha!==ticket.sha256||length!==Number(ticket.bytes)))return fail('Upload integrity mismatch');
  let format='',mime='',metadata:any={};
  if(kind==='model'){
   const view=new DataView(data.buffer);if(length<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==length||view.getUint32(16,true)!==0x4e4f534a)return fail('Valid self-contained GLB 2.0 required');
   const size=view.getUint32(12,true);if(size>5000000||size+20>length)return fail('Invalid GLB structure');const gltf=JSON.parse(new TextDecoder().decode(data.slice(20,20+size)));
   if((gltf.nodes?.length||0)>10000||!gltf.meshes?.length||!gltf.scenes?.length)return fail('Invalid model hierarchy');
   if([...(gltf.buffers||[]),...(gltf.images||[])].some(x=>x.uri))return fail('External or embedded URI assets are unsupported; use GLB buffer views');
   if((gltf.extensionsRequired||[]).some((x:string)=>!['EXT_meshopt_compression','KHR_mesh_quantization','KHR_materials_clearcoat','KHR_materials_transmission','KHR_materials_ior','KHR_texture_transform'].includes(x)))return fail('Unsupported GLB extension');
   const buffers=gltf.buffers||[],views=gltf.bufferViews||[],accessors=gltf.accessors||[];
   if(buffers.length>2||!buffers.length||buffers.some((b:any)=>!Number.isSafeInteger(b.byteLength)||b.byteLength<0||b.byteLength>134217728)||views.length>50000||accessors.length>100000)return fail('Model resource limits exceeded');
   const binOffset=20+size;if(binOffset+8>length||view.getUint32(binOffset+4,true)!==0x004e4942||view.getUint32(binOffset,true)+binOffset+8!==length)return fail('Invalid embedded binary chunk');
   if(buffers[0].byteLength>view.getUint32(binOffset,true))return fail('Invalid binary buffer length');
   for(const v of views){const compressed=v.extensions?.EXT_meshopt_compression;if(!Number.isSafeInteger(v.byteLength)||v.byteLength<0||!buffers[v.buffer]||(v.byteOffset||0)+v.byteLength>buffers[v.buffer].byteLength)return fail('Invalid buffer view');if(compressed&&(!Number.isSafeInteger(compressed.count)||compressed.count>12000000||!buffers[compressed.buffer]||(compressed.byteOffset||0)+compressed.byteLength>buffers[compressed.buffer].byteLength))return fail('Invalid compressed geometry');}
   if(accessors.some((a:any)=>!Number.isSafeInteger(a.count)||a.count<0||a.count>12000000))return fail('Geometry accessor limit exceeded');
   metadata={nodes:gltf.nodes.map((n:any,i:number)=>({index:i,name:String(n.name||'Part '+i).slice(0,200),children:n.children||[]})),meshes:gltf.meshes.length,source:gltf.extras||{},validated:true};format='glb';mime='model/gltf-binary';
  }else if(kind==='master'){
   if(!new TextDecoder().decode(data.slice(0,256)).includes('ISO-10303-21'))return fail('Original STEP/STP required');format='step';mime='application/octet-stream';
  }else if(data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71){if(length>8388608)return fail('Image limit 8 MiB');format='png';mime='image/png';}
  else if(data[0]===255&&data[1]===216&&kind!=='thumbnail'){if(length>8388608)return fail('Image limit 8 MiB');format='jpg';mime='image/jpeg';}
  else if(kind==='datasheet'&&new TextDecoder().decode(data.slice(0,5))==='%PDF-'){format='pdf';mime='application/pdf';}
  else return fail('Supported formats: GLB, STEP/STP, PNG, JPEG and PDF');
  const path=id+'/'+kind+'/'+sha+'.'+format;
  const result=await admin.storage.from('specimen-vault-private').upload(path,data,{contentType:mime,upsert:false,cacheControl:'0'});
  if(result.error&&!/already exists|duplicate/i.test(result.error.message))return fail('Private storage upload failed',503);
  const registered=await admin.rpc('specimen115b_ingest',{p_specimen:id,p_kind:kind,p_path:path,p_sha:sha,p_bytes:length,p_format:format,p_metadata:metadata,p_actor:actor});
  if(registered.error)return fail('Upload retained privately; registration failed. Reload and retry.',409);
  return new Response(JSON.stringify(registered.data),{headers});
 }catch{return fail('Could not validate or store this asset');}
});
