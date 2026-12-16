// Temporary, read-only GetOrders evidence bridge; no scope expansion or writes.
// The provider has announced decommissioning on 2027-06-30. Not a permanent integration.
import {buyerHashes} from './deletion.mjs';
const NS='urn:ebay:apis:eBLBaseComponents', endpoint='https://api.ebay.com/ws/api.dll';
const validRef=x=>typeof x==='string'&&/^[0-9]{2}-[0-9]{5}-[0-9]{5}$/.test(x);
const fields=['OrderID','BuyerUserID','SellerUserID','EIASToken'];
const cap=240000;
export function buildRequest(refs){
 if(!Array.isArray(refs)||!refs.length||refs.length>100||new Set(refs).size!==refs.length||!refs.every(validRef))throw Error('Invalid bounded order scope');
 const select=['Ack','Errors','HasMoreOrders','ReturnedOrderCountActual','OrderArray.Order.OrderID','OrderArray.Order.BuyerUserID','OrderArray.Order.SellerUserID','OrderArray.Order.EIASToken'];
 return '<?xml version="1.0" encoding="utf-8"?><GetOrdersRequest xmlns="'+NS+'"><OrderIDArray>'+refs.map(x=>'<OrderID>'+x+'</OrderID>').join('')+'</OrderIDArray><OrderRole>Seller</OrderRole><Pagination><EntriesPerPage>100</EntriesPerPage><PageNumber>1</PageNumber></Pagination>'+select.map(x=>'<OutputSelector>'+x+'</OutputSelector>').join('')+'</GetOrdersRequest>';
}
export function parseEvidence(xml,Parser,refs){
 if(typeof xml!=='string'||xml.length>cap||!Array.isArray(refs)||!refs.every(validRef)||refs.length>100)throw Error('Invalid evidence envelope');
 const parser=new Parser({xmlns:true}),stack=[],rows=[],meta={};
 let current=null,invalid=false;
 const die=()=>{throw Error('Unverified XML evidence')};
 parser.on('doctype',die);parser.on('error',die);
 parser.on('opentag',tag=>{
  if(tag.uri!==NS||stack.length>=12)die();
  if(!stack.length&&tag.local!=='GetOrdersResponse')die();
  if(stack.length&&stack.at(-1).scalar)die();
  const path=[...stack.map(s=>s.name),tag.local].join('/');
  if(path==='GetOrdersResponse/Errors')invalid=true;
  if(path==='GetOrdersResponse/OrderArray/Order'){if(current||rows.length>=100)die();current={};}
  const scalar=(path.startsWith('GetOrdersResponse/OrderArray/Order/')&&stack.length===3&&fields.includes(tag.local))||
   (stack.length===1&&['Ack','HasMoreOrders','ReturnedOrderCountActual'].includes(tag.local));
  stack.push({name:tag.local,scalar,text:''});
 });
 const append=t=>{const s=stack.at(-1);if(s?.scalar){s.text+=t;if(s.text.length>2048)die();}else if(!stack.length&&t.trim())die()};
 parser.on('text',append);parser.on('cdata',die);
 parser.on('closetag',()=>{
  const s=stack.pop();if(!s)die();
  const parent=stack.map(x=>x.name).join('/');
  if(s.scalar){const target=parent==='GetOrdersResponse'?meta:current;if(!target||Object.hasOwn(target,s.name))die();target[s.name]=s.text;}
  if(parent==='GetOrdersResponse/OrderArray'&&s.name==='Order'){if(!current)die();rows.push(current);current=null;}
 });
 parser.write(xml).close();
 if(invalid||meta.Ack!=='Success'||meta.HasMoreOrders!=='false'||!/^[0-9]{1,3}$/.test(meta.ReturnedOrderCountActual??'')||Number(meta.ReturnedOrderCountActual)!==rows.length||rows.some(r=>!validRef(r.OrderID)||!refs.includes(r.OrderID))||new Set(rows.map(r=>r.OrderID)).size!==rows.length)die();
 return rows;
}
export async function readStableEvidence({refs,access,fetcher,Parser,clock=Date.now}){
 if(clock()>=Date.parse('2027-06-30T00:00:00Z'))return {status:'retired',rows:[]};
 const body=buildRequest(refs);
 if(typeof access!=='string'||!access)return {status:'unavailable',rows:[]};
 try{
  const res=await fetcher(endpoint,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(7000),
   headers:{'Content-Type':'text/xml; charset=utf-8','X-EBAY-API-CALL-NAME':'GetOrders','X-EBAY-API-SITEID':'3','X-EBAY-API-COMPATIBILITY-LEVEL':'1489','X-EBAY-API-IAF-TOKEN':access},body});
  if(!res.ok){await res.body?.cancel();return {status:[401,403].includes(res.status)?'permission-denied':res.status===429?'rate-limited':'unavailable',rows:[]};}
  if(!/^(?:text|application)\/(?:[a-z.+-]+\+)?xml\b/i.test(res.headers.get('content-type')??'')||Number(res.headers.get('content-length'))>cap||!res.body){await res.body?.cancel();return {status:'unverified',rows:[]};}
  const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let length=0,xml='';
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>cap)throw Error();xml+=decoder.decode(value,{stream:true});}xml+=decoder.decode();}
  catch{await reader.cancel().catch(()=>{});return {status:'unverified',rows:[]};}
  try{return {status:'observed',rows:parseEvidence(xml,Parser,refs)};}catch{return {status:'unverified',rows:[]};}
 }catch{return {status:'unavailable',rows:[]};}
}
export async function stableCoverage({eligible,readStable,salt,seller}){
 // Only references already matched by the current Fulfillment read and saved username proof.
 const rows=eligible.filter(x=>validRef(x.ref)&&typeof x.username==='string'&&buyerHashes(salt,{username:x.username}).length);
 const unique=new Set(rows.map(x=>x.ref));if(unique.size!==rows.length||rows.length>100)throw Error('Ambiguous eligible scope');
 const report={status:'not-attempted',eligible:rows.length,exact:0,usernameAgreement:0,sellerMismatch:0,identityMismatch:0,stableObserved:0,unavailable:rows.length,mayClose:false,mayActivate:false};
 const keys=new Map();
 if(!rows.length)return {report,keys};
 const reply=await readStable(rows.map(x=>x.ref));
 report.status=reply.status;
 if(reply.status!=='observed')return {report,keys};
 for(const local of rows){
  const found=reply.rows.filter(x=>x.OrderID===local.ref);if(found.length!==1)continue;
  report.exact++;report.unavailable--;
  const raw=found[0];
  if(![seller.username,seller.userId].some(v=>typeof v==='string'&&v===raw.SellerUserID)){report.sellerMismatch++;continue;}
  if(typeof raw.BuyerUserID!=='string'||raw.BuyerUserID.toLowerCase()!==local.username.toLowerCase()){report.identityMismatch++;continue;}
  report.usernameAgreement++;
  const observed=buyerHashes(salt,{eiasToken:raw.EIASToken});
  if(observed.length===1){report.stableObserved++;keys.set(local.ref,observed[0]);}
 }
 return {report,keys};
}
