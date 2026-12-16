import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {SaxesParser} from 'saxes';
const bundle=JSON.parse(await readFile(new URL('../../docs/architecture/nexus-privacy-integrity/edge-full-release-candidate.json',import.meta.url),'utf8')).packages.marketplace116;
const dir=await mkdtemp(join(tmpdir(),'nexus-stable-'));
try{
 for(const [n,c] of Object.entries({...bundle.originals,...bundle.replacements}))await writeFile(join(dir,n),c);
 await writeFile(join(dir,'trading-stable-evidence.mjs'),await readFile(new URL('trading-stable-evidence.mjs',import.meta.url),'utf8'));
 const {buildRequest,parseEvidence,readStableEvidence,stableCoverage}=await import(pathToFileURL(join(dir,'trading-stable-evidence.mjs')));
 const {buyerHashes}=await import(pathToFileURL(join(dir,'deletion.mjs')));
 const refs=['01-12345-12345','02-12345-12345','03-12345-12345'];
 const ns='urn:ebay:apis:eBLBaseComponents',salt='fixture-salt-not-real-000000000001';
 const row=(r,buyer='FixtureBuyer',seller='FixtureSeller',token='FixtureToken')=>'<Order><OrderID>'+r+'</OrderID><BuyerUserID>'+buyer+'</BuyerUserID><SellerUserID>'+seller+'</SellerUserID><EIASToken>'+token+'</EIASToken></Order>';
 const xml=(rows,ack='Success',more='false',n=rows.length)=>'<GetOrdersResponse xmlns="'+ns+'"><Ack>'+ack+'</Ack><HasMoreOrders>'+more+'</HasMoreOrders><ReturnedOrderCountActual>'+n+'</ReturnedOrderCountActual><OrderArray>'+rows.join('')+'</OrderArray></GetOrdersResponse>';
 assert(buildRequest(refs).includes('<OrderRole>Seller</OrderRole>'));
 assert(!buildRequest(refs).includes('ShippingAddress'));
 for(const bad of [[],['<bad>'],[refs[0],refs[0]],Array(101).fill(refs[0])])assert.throws(()=>buildRequest(bad));
 const good=xml([row(refs[0]),row(refs[1],'WrongBuyer'),row(refs[2],'FixtureBuyer','WrongSeller')]);
 assert.equal(parseEvidence(good,SaxesParser,refs).length,3);
 for(const bad of [
  good.replace(ns,'urn:wrong'),good.replace('Success','Failure'),good.replace('false','true'),
  good.replace('Actual>3','Actual>4'),xml([row(refs[0]),row(refs[0])]),xml([row('99-99999-99999')]),
  good.replace('<OrderID>','<OrderID><Nested/>'),good.replace('</OrderID>','</OrderID><OrderID>'+refs[0]+'</OrderID>'),
  '<!DOCTYPE GetOrdersResponse [<!ENTITY x SYSTEM "https://fixture.invalid">]>'+good,
  good.replace('FixtureToken','&x;'),good.replace('<Ack>','<Errors/><Ack>'),good.replace('<Ack>','<Ack><![CDATA[Success]]></Ack><Ack>')
 ])assert.throws(()=>parseEvidence(bad,SaxesParser,refs));
 let calls=0;
 const response=async(url,init)=>{calls++;assert.equal(url,'https://api.ebay.com/ws/api.dll');assert.equal(init.method,'POST');assert.equal(init.redirect,'error');assert.equal(init.headers['X-EBAY-API-CALL-NAME'],'GetOrders');assert.equal(init.headers['X-EBAY-API-IAF-TOKEN'],'fixture-token');return new Response(good,{headers:{'content-type':'text/xml'}});};
 const args={refs,access:'fixture-token',fetcher:response,Parser:SaxesParser,clock:()=>Date.parse('2026-12-16T09:00:00Z')};
 const observed=await readStableEvidence(args);assert.equal(observed.status,'observed');assert.equal(observed.rows.length,3);
 assert.equal((await readStableEvidence({...args,fetcher:async()=>new Response(null,{status:403})})).status,'permission-denied');
 assert.equal((await readStableEvidence({...args,fetcher:async()=>new Response('{"data":"bad"}',{headers:{'content-type':'application/json'}})})).status,'unverified');
 assert.equal((await readStableEvidence({...args,fetcher:async()=>new Response('a'.repeat(240001),{headers:{'content-type':'text/xml'}})})).status,'unverified');
 assert.equal((await readStableEvidence({...args,clock:()=>Date.parse('2027-06-30T00:00:00Z')})).status,'retired');assert.equal(calls,1);
 const result=await stableCoverage({eligible:[...refs.map(ref=>({ref,username:'FixtureBuyer'})),{ref:'local-test-only',username:'FixtureBuyer'}],readStable:async selected=>{assert.deepEqual(selected,refs);return observed;},salt,seller:{username:'FixtureSeller',userId:'FixtureSellerID'}});
 assert.deepEqual(result.report,{status:'observed',eligible:3,exact:3,usernameAgreement:1,sellerMismatch:1,identityMismatch:1,stableObserved:1,unavailable:0,mayClose:false,mayActivate:false});
 assert.equal(result.keys.get(refs[0]),buyerHashes(salt,{eiasToken:'FixtureToken'})[0]);
 assert(!JSON.stringify(result.report).includes('Fixture'));assert(!JSON.stringify(result.report).includes(refs[0]));
 const denied=await stableCoverage({eligible:refs.map(ref=>({ref,username:'FixtureBuyer'})),readStable:async()=>({status:'permission-denied',rows:[]}),salt,seller:{username:'FixtureSeller'}});
 assert.equal(denied.report.stableObserved,0);assert.equal(denied.report.mayClose,false);
 console.log('Temporary stable evidence: exact seller/order/username linkage, typed EIAS hash, malformed/paginated/duplicate/DTD/XXE rejection, denied consent, bounded response, retirement cutoff and aggregate-only output passed.');
}finally{await rm(dir,{recursive:true,force:true})}
