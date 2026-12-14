import {exec,read,end} from '../nexus-core/db.mjs';
import assert from 'node:assert/strict';
assert.equal(process.env.PGDATABASE,'nexus_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
try{
 for(const p of ['forge','chain'])await exec(read(p+'/fixture.sql'));
 for(const p of ['forge','chain'])await exec(read(p+'/candidate.sql'));
 await exec(read('../nexus-ascension/conflicts.sql'));
 await exec(`create role authenticator login noinherit password 'fixture_gateway_only';
 grant anon,authenticated to authenticator;
 create or replace function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub',nullif(current_setting('request.jwt.claim.sub',true),''))::uuid $$;
 revoke all on public.orders,public.order_financial_records from anon,authenticated;
 grant usage on schema public to anon,authenticated;`);
 console.log('Disposable gateway fixture ready');
}finally{await end();}
