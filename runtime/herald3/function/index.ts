import {sendOrderMail} from './smtp.ts'
import {confirmation,welcome,issue} from './mail.ts'
const origin='https://apparitioninstruments.co.uk', site=origin+'/newsletter/'
const url=Deno.env.get('SUPABASE_URL')!, key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const office="46 Sherwood Road, Rainworth, Mansfield, England, NG21 0LJ"
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
async function deliver(to:string,mail:ReturnType<typeof confirmation>){
 await sendOrderMail(Deno.env,{to,...mail})
}
Deno.serve(async(req:Request)=>{
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey, authorization, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
 const reply=(v:unknown,status=200)=>Response.json(v,{headers,status})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST'||req.headers.get('origin')!==origin||!req.headers.get('content-type')?.startsWith('application/json'))return reply({},403)
 try{
  const raw=await req.text()
  if(raw.length>20000)return reply({},413)
  const {action,...data}=JSON.parse(raw)
  let actor:string|null=null
  async function rpc(p_action:string,p_data:unknown){
   const r=await fetch(url+'/rest/v1/rpc/herald3_letters',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_actor:actor,p_action,p_data})})
   if(!r.ok)throw Error('Operation failed')
   return await r.json()
  }
  if(action==='join'){
   const email=String(data.email||'').trim().toLowerCase()
   if(data.consent!==true||!/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)||email.length>254)return reply({},400)
   if(data.company)return reply({ok:true})
   const live=await fetch(site,{redirect:'error',signal:AbortSignal.timeout(5000)})
   if(!live.ok||!(await live.text()).includes('id="join-letter"'))return reply({},503)
   const {ticket}=await rpc('join',{email})
   if(ticket)await deliver(email,confirmation(ticket)).catch(()=>console.error('Newsletter confirmation SMTP error'))
   return reply({ok:true})
  }
  if(action==='stop'||action==='confirm'){
   if(typeof data.token!=='string'||!uuid.test(data.token))return reply({},400)
   const result=await rpc(action,{token:data.token})
   if(action==='confirm'&&result.ok===true&&result.receipt){
    // Only the private receipt created in this confirmation can claim a welcome.
    // Never expose a receipt, email or unsubscribe token in the public response.
    const receipt=result.receipt
    try{
     const item=await rpc('welcome_claim',{receipt})
     if(item.email){
      let outcome='accepted'
      try{await deliver(item.email,welcome(item.token,item.offer===true,office))}
      catch(e){outcome=(e as {outcome?:string}).outcome==='failed'?'failed':'unknown'}
      await rpc('welcome_finish',{receipt,result:outcome})
     }
    }catch{console.error('Welcome delivery could not be verified')}
   }
   return reply({ok:result.ok===true})
  }
  if(!['desk','save','discard','launch','remove','next','welcome_config'].includes(action))return reply({},403)
  const Authorization=req.headers.get('authorization')||''
  if(!Authorization.startsWith('Bearer '))return reply({},401)
  const auth=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization}})
  if(!auth.ok)return reply({},403)
  actor=(await auth.json()).id
  if(!actor)return reply({},403)
  if(action!=='next')return reply(await rpc(action,data))
  const item=await rpc('claim',{id:data.id})
  if(!item.member)return reply({done:true})
  let result='accepted'
  try{await deliver(item.email,issue(item.token,item.subject,item.body,office))}
  catch(e){result=(e as {outcome?:string}).outcome==='failed'?'failed':'unknown'}
  await rpc('finish',{id:data.id,member:item.member,result})
  return reply({result})
 }catch{return reply({},409)}
})
