"""Invented row shapes and data. Only namespace and object counts are modelled."""
from archive import HERE, SLOTS
import json
import sys

sys.path.insert(0,str(HERE.parent/'storage'))
from test_objects import fixture

ROLES = """
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE anchor_reader NOLOGIN;
GRANT authenticated TO anchor_reader;
"""

MANAGED = {
    'auth':['identities','users'],
    'storage':['buckets','objects'],
    'supabase_migrations':['schema_migrations']
}


def profile():
    names={s:[f'slot_{i:03d}' for i in range(1,n+1)] for s,(n,_,_) in SLOTS.items()}
    return {'schemas':{**names,**MANAGED},'extensions':{'plpgsql':'1.0'},
            'roles':['anchor_reader','anon','authenticated','postgres','service_role']}


def seed():
    # In PG17, --schema=public can emit CREATE SCHEMA public while ACL
    # deltas assume the initdb grant to PUBLIC already exists. Model an
    # explicit least-privilege application schema from the outset. Only the
    # empty initdb namespace in our fresh synthetic cluster is replaced.
    sql=[ROLES, 'DROP SCHEMA public; CREATE SCHEMA public AUTHORIZATION postgres; '
                'REVOKE ALL ON SCHEMA public FROM PUBLIC;']
    for ns in profile()['schemas']:
        if ns!='public':
            sql.append(f'CREATE SCHEMA "{ns}";')
    sql.append("""
    CREATE TABLE auth.users(id int PRIMARY KEY);
    INSERT INTO auth.users VALUES(1),(2);
    CREATE TABLE auth.identities(actor int PRIMARY KEY REFERENCES auth.users, provider text NOT NULL);
    INSERT INTO auth.identities VALUES(1,'fixture'),(2,'fixture');
    CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean NOT NULL CHECK(NOT public));
    CREATE TABLE storage.objects(bucket_id text REFERENCES storage.buckets,name text, version text NOT NULL,
        metadata jsonb NOT NULL, PRIMARY KEY(bucket_id,name));
    CREATE TABLE supabase_migrations.schema_migrations(version bigint PRIMARY KEY);
    INSERT INTO supabase_migrations.schema_migrations SELECT generate_series(1,144);
    """)
    items=fixture()[0]['objects']
    def quote(x):
        return "'"+x.replace("'","''")+"'"
    for bucket in sorted({i['bucket'] for i in items}):
        sql.append(f'INSERT INTO storage.buckets VALUES({quote(bucket)},false);')
    for item in items:
        values=[item['bucket'],item['path'],item['version'],json.dumps({'size':item['bytes'],'sha256':item['sha256']})]
        sql.append('INSERT INTO storage.objects VALUES('+','.join(map(quote,values))+');')
    for ns,(count,functions,definers) in SLOTS.items():
        sql.append(f'GRANT USAGE ON SCHEMA "{ns}" TO authenticated;')
        for name in profile()['schemas'][ns]:
            table=f'"{ns}".{name}'
            sql.append(f"""
              CREATE TABLE {table}(
                id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                actor int NOT NULL REFERENCES auth.users,
                request_id int NOT NULL UNIQUE,
                gross integer NOT NULL CHECK(gross>=0),
                refund integer NOT NULL CHECK(refund BETWEEN 0 AND gross),
                balance integer GENERATED ALWAYS AS (gross-refund) STORED,
                evidence jsonb NOT NULL);
              INSERT INTO {table}(actor,request_id,gross,refund,evidence)
                SELECT i,i,100*i,5*i,jsonb_build_object('version',i) FROM generate_series(1,2) AS i;
              ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
              ALTER TABLE {table} FORCE ROW LEVEL SECURITY;
              CREATE POLICY own_receipts ON {table} FOR SELECT TO authenticated
               USING(actor=current_setting('fixture.actor',true)::integer);
              GRANT SELECT ON {table} TO authenticated;
            """)
        for index in range(functions):
            fn=f'"{ns}".probe_{index:03d}'
            auth='DEFINER' if index<definers else 'INVOKER'
            sql.append(f"""
            CREATE FUNCTION {fn}(x int) RETURNS int LANGUAGE SQL IMMUTABLE STRICT
               SECURITY {auth} SET search_path TO '' AS $$SELECT $1 + {index}$$;
            REVOKE ALL ON FUNCTION {fn}(int) FROM PUBLIC;
            GRANT EXECUTE ON FUNCTION {fn}(int) TO authenticated;
            """)
    sql.append("""
    CREATE VIEW public.control_total WITH (security_invoker=true) AS SELECT sum(balance) AS net FROM public.slot_001;
    GRANT SELECT ON public.control_total TO authenticated;
    """)
    return '\n'.join(sql)


PROBE = """
BEGIN;
DO $$ BEGIN
 ASSERT (SELECT net=285 FROM public.control_total);
 ASSERT (SELECT count(*)=61 FROM storage.objects);
 ASSERT (SELECT count(*)=144 FROM supabase_migrations.schema_migrations);
 ASSERT NOT has_schema_privilege('anon','public','USAGE');
 ASSERT has_schema_privilege('authenticated','public','USAGE');
 ASSERT NOT has_table_privilege('anon','public.slot_001','SELECT');
 ASSERT NOT has_function_privilege('anon','ironclad_v.probe_000(int)','EXECUTE');
 ASSERT NOT has_table_privilege('authenticated','auth.users','SELECT');
 BEGIN
  UPDATE public.slot_001 SET actor=999 WHERE id=1;
  RAISE EXCEPTION 'orphan allowed';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
  UPDATE public.slot_001 SET refund=gross+1 WHERE id=1;
  RAISE EXCEPTION 'refund exceeds total';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.slot_001(id,actor,request_id,gross,refund,evidence)
 OVERRIDING SYSTEM VALUE VALUES(100,1,1,100,5,'{}') ON CONFLICT(request_id) DO NOTHING;
 ASSERT NOT FOUND;
 ASSERT (SELECT net=285 FROM public.control_total);
END $$;
SET LOCAL ROLE anchor_reader;
SET LOCAL fixture.actor='1';
DO $$ BEGIN
 ASSERT (SELECT net=95 FROM public.control_total);
 ASSERT (SELECT count(*)=1 FROM public.slot_001);
 ASSERT ironclad_v.probe_000(7)=7 AND ironclad_v.probe_001(7)=8;
 BEGIN
  UPDATE public.slot_001 SET gross=0;
  RAISE EXCEPTION 'update bypass';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL fixture.actor='2';
DO $$ BEGIN ASSERT (SELECT net=190 FROM public.control_total); END $$;
ROLLBACK;
"""
