import assert from 'node:assert/strict';import pg from 'pg';
assert.equal(process.env.PGDATABASE,'commerce_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const clients=await Promise.all([0,1,2].map(async()=>{const c=new pg.Client();await c.connect();await c.query("set statement_timeout='12s';set lock_timeout='8s'");return c}));
const [a,b,q]=clients;const ids=['11000000-1111-4111-8111-000000000501','11000000-1111-4111-8111-000000000502'];
const until=Math.floor(Date.now()/1000)+2700;
try{
 await a.query('begin');
 const first=await a.query('select public.convergence92_prepare($1,$2,$3) p',[ids[0],'fixture:one',until]);
 const plan=first.rows[0].p;
 const second=b.query('select public.convergence92_prepare($1,$2,$3) p',[ids[1],'fixture:two',until]).then(v=>({v}),e=>({e}));
 // Observe the competing query waiting on the actual database lock.
 let blocked=false;for(let i=0;i<40;i++){const x=await q.query('select cardinality(pg_blocking_pids($1))>0 blocked',[b.processID]);if(x.rows[0].blocked){blocked=true;break;}await new Promise(r=>setTimeout(r,50));}
 assert.equal(blocked,true,'second reservation never waited on first');
 await a.query('commit');
 const fail=await second;assert.ok(fail.e,'second reservation must fail');assert.equal(fail.e.code,'23514');
 assert.equal((await q.query('select count(*)::int n from dominion79.holds where order_id=any($1::uuid[])',[ids])).rows[0].n,1);
 assert.equal((await q.query('select count(*)::int n from convergence87.checkout_plans where order_id=any($1::uuid[])',[ids])).rows[0].n,1);
 await q.query('select public.convergence92_attach($1,$2,$3)',[ids[0],plan.binding,'cs_live_MULTI0001']);
 const t=Math.floor(Date.now()/1000);const event={object:'event',id:'evt_MULTI0001',type:'checkout.session.completed',livemode:true,created:t,data:{object:{object:'checkout.session',livemode:true,id:'cs_live_MULTI0001',client_reference_id:ids[0],metadata:{dominion_binding:plan.binding},amount_total:1288,currency:'gbp',status:'complete',payment_status:'paid',payment_intent:'pi_MULTI0001',customer_details:{name:'Fixture Customer',email:'fixture@example.invalid'},shipping_details:{name:'Fixture Customer',address:{line1:'Fixture Street',city:'Fixture',postal_code:'XX1 1XX',country:'GB'}}}}};
 await a.query('begin');
 const paid=await a.query('select public.fixture_signed($1::jsonb) v',[JSON.stringify(event)]);assert.equal(paid.rows[0].v.outcome,'paid');
 const retry=b.query('select public.fixture_signed($1::jsonb) v',[JSON.stringify(event)]).then(v=>({v}),e=>({e}));
 blocked=false;for(let i=0;i<40;i++){const x=await q.query('select cardinality(pg_blocking_pids($1))>0 blocked',[b.processID]);if(x.rows[0].blocked){blocked=true;break;}await new Promise(r=>setTimeout(r,50));}
 assert.equal(blocked,true,'replay never waited on first settlement');
 await a.query('commit');
 const replay=await retry;if(replay.e)throw replay.e;assert.equal(replay.v.rows[0].v.outcome,'duplicate');
 const stock=await q.query("select component_id,quantity::int from inventory where component_id in ('multi-cap','ordinary-cap') order by component_id");assert.deepEqual(stock.rows,[{component_id:'multi-cap',quantity:1},{component_id:'ordinary-cap',quantity:0}]);
 const batches=await q.query("select remaining::int from ironclad69.batches where component_id='multi-cap' order by id");assert.deepEqual(batches.rows.map(x=>x.remaining),[1,0,0]);
 const provenance=await q.query('select component_id,quantity::int,batches,cardinality(measured_units) picks from dominion79.provenance where order_id=$1 order by component_id',[ids[0]]);
 assert.equal(provenance.rows.length,2);assert.equal(provenance.rows[0].picks,2);assert.equal(provenance.rows[0].batches.length,2);assert.equal(provenance.rows[1].picks,0);
 assert.equal((await q.query("select count(*)::int n from ironclad69.movements where component_id in ('multi-cap','ordinary-cap')")).rows[0].n,2);
 assert.equal((await q.query('select count(*)::int n from dominion79.active_units where order_id=any($1::uuid[])',[ids])).rows[0].n,0);
 console.log('UNITY actual competing reservation and signed-event replay blocked on database locks; one winner, two batches and two components consumed exactly once');
}finally{await Promise.allSettled(clients.map(c=>c.end()));}
