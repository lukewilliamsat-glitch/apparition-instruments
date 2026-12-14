import pg from 'pg';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
assert.equal(process.env.PGDATABASE,'nexus_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new pg.Client();await db.connect();
try{
 await db.query(`alter table public.orders add column if not exists external_reference text;
 alter table marketplace116.link add column if not exists env text,add column if not exists subject text,add column if not exists ref text;
 create table marketplace116.connection(env text not null,subject text not null,expires_at timestamptz not null,primary key(env,subject));
 grant service_role to authenticator;
 update public.orders set external_reference='11-12345-12345' where reference='AI-010055';
 update public.orders set external_reference='11-12345-12346' where reference='AI-010106';
 insert into marketplace116.connection values('production','fixture-seller',now()+interval '1 hour');
 insert into marketplace116.link(order_id,env,subject,ref) select id,'production','fixture-seller',external_reference from public.orders where reference in ('AI-010055','AI-010106');`);
 await db.query(readFileSync(new URL('diagnostic/lookup.sql',import.meta.url),'utf8'));
 console.log('FINAL_GATES fixture and exact diagnostic lookup installed');
}finally{await db.end();}
