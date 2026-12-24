"""Shared PostgreSQL 17 capture engine. Never print SQL, server diagnostics or data."""
from contextlib import contextmanager
from pathlib import Path
import hashlib
import json
import os
import re
import select
import shutil
import subprocess
import sys
from time import monotonic

HERE = Path(__file__).resolve().parent
PG = ('psql', '-XqAtw', '-v', 'ON_ERROR_STOP=1')
SLOTS = json.loads((HERE/'slots.json').read_bytes())
MANAGED = {'auth','storage','supabase_migrations'}
PROVIDERS = {'extensions','supabase_functions','realtime','vault','graphql','graphql_public',
             'cron','net','pgsodium','pgsodium_masks','_realtime','_analytics','pgbouncer'}
NAME = re.compile('[a-z_][a-z_0-9]{0,62}')


class Rejected(Exception):
    pass


def check(ok, why):
    if not ok:
        raise Rejected(why)


def stage(label):
    print(label,file=sys.stderr,flush=True)


def ms(start):
    return round((monotonic()-start)*1000)


def run(*cmd, text=None):
    p = subprocess.run(cmd, input=text.encode() if text is not None else None,
                       stdin=subprocess.DEVNULL if text is None else None,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=1800)
    if p.returncode:
        code = re.search(rb'ERROR:\s+([0-9A-Z]{5}):',p.stderr)
        hint = ' '+code[1].decode() if code else ''
        if cmd[0]=='pg_restore' and '--verbose' in cmd:
            # Synthetic drill only. Emit a bounded classification, never
            # the failed query, parameters or COPY context.
            details=p.stderr.decode('utf8','replace')
            classes=('already exists','does not exist','out of shared memory','invalid input syntax',
                     'cannot insert','cannot execute','syntax error','permission denied',
                     'violates','duplicate key','not enough','No space left','could not extend',
                     'read-only','invalid command','could not open','could not read','connection',
                     'must be owner','cannot be executed','must be superuser','does not match')
            category=next((m for m in classes if m in details),'unclassified')
            kinds=re.findall(r'pg_restore: (?:creating|processing data for table) ([A-Za-z_0-9.]+)',details)
            last=kinds[-1] if kinds else 'start'
            hint+=' ('+category+', '+last+')'
        raise Rejected('PostgreSQL operation failed: '+cmd[0]+hint)
    return p.stdout.decode()


def sql(text):
    return run(*PG,'-v','VERBOSITY=verbose','-f','-',text=text).strip()


def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda:stream.read(1048576),b''):
            h.update(block)
    return h.hexdigest()


def write(path,value):
    with path.open('x') as stream:
        json.dump(value,stream,sort_keys=True,separators=(',',':'))
        stream.write('\n')


@contextmanager
def snapshot():
    with subprocess.Popen(PG, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, text=True) as keeper:
        try:
            keeper.stdin.write("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n"
                               "SELECT pg_catalog.pg_export_snapshot();\n")
            keeper.stdin.flush()
            check(select.select([keeper.stdout],[],[],20)[0],'Snapshot timed out')
            token=keeper.stdout.readline().strip()
            check(re.fullmatch('[0-9A-Fa-f-]{6,64}',token),'No exported snapshot')
            yield token
            check(keeper.poll() is None,'Snapshot expired')
        finally:
            keeper.stdin.close()
            try:
                keeper.wait(timeout=5)
            except subprocess.TimeoutExpired:
                keeper.kill()


def prefix(token):
    return ("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n"+
            (f"SET TRANSACTION SNAPSHOT '{token}';\n" if token else '')+
            "SET search_path=pg_catalog; SET row_security=off;\n")


def catalog(token=None):
    return json.loads(sql(prefix(token)+"""
    SELECT json_build_object(
      'version',current_setting('server_version_num')::int,
      'schemas',(SELECT json_object_agg(nspname,
        ARRAY(SELECT relname FROM pg_class WHERE relnamespace=n.oid AND relkind IN ('r','p','f','m')
              ORDER BY relname COLLATE "C")) FROM pg_namespace n
              WHERE nspname !~ '^pg_' AND nspname<>'information_schema'),
      'roles',(SELECT json_agg(rolname ORDER BY rolname COLLATE "C") FROM pg_roles WHERE rolname !~ '^pg_'),
      'extensions',(SELECT json_object_agg(extname,extversion) FROM pg_extension),
      'large_objects',(SELECT count(*) FROM pg_largeobject_metadata));
    """))


def discover(profile,token=None):
    observed=catalog(token)
    scopes=profile['schemas']
    excluded=profile.get('exclude',{})
    check(set(excluded)<=PROVIDERS and not set(scopes)&set(excluded),'Unapproved provider exclusion')
    check(set(scopes)>=set(SLOTS)|MANAGED and all(NAME.fullmatch(s) for s in scopes),'Incomplete scope')
    check(all(len(scopes[s])>=v[0] for s,v in SLOTS.items()),'Missing table positions')
    check(all(scopes[s] for s in MANAGED),'Empty managed scope')
    check(observed['version']==170006 and observed['large_objects']==0,'Unsupported version or large objects')
    check(observed['schemas']=={**scopes,**excluded},'Schema or table review required')
    check(observed['roles']==profile['roles'],'Role review required')
    check(observed['extensions']==profile['extensions'],'Extension review required')
    guard="""SELECT NOT EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
    WHERE n.nspname IN (:scope) AND (relkind IN ('f','m','p') OR relpersistence<>'p'))
    AND EXISTS(SELECT FROM pg_proc WHERE pronamespace='ironclad_v'::regnamespace);"""
    check(sql(prefix(token)+scope(guard,profile))=='t','Unsupported relation or missing routine')


def scope(query,profile):
    check(all(NAME.fullmatch(s) for s in profile['schemas']),'Unsafe namespace')
    return query.replace(':scope',','.join("'"+s+"'" for s in sorted(profile['schemas'])))


def definitions(profile,token=None):
    body=(HERE/'manifest.sql').read_text()
    body="WITH ns AS ("+body.split('WITH ns AS (',1)[1]
    rows=sql(prefix(token)+"SET timezone='UTC';\n"+scope(body,profile))
    return [json.loads(line) for line in rows.splitlines()]


def manifest(profile,token=None):
    query=scope((HERE/'manifest.sql').read_text(),profile)
    return [json.loads(line) for line in sql(prefix(token)+query).splitlines()]


def objects(profile,token=None):
    # Optional reviewed digest columns on a separate inventory table. No
    # arbitrary SQL is interpolated, only simple validated identifiers.
    source=profile.get('asset_digest_columns')
    sha="o.metadata->>'sha256'"
    join=''
    if source:
        check(len(source)==5,'Invalid digest mapping')
        ns,rel,bucket,path,field=source
        check(all(NAME.fullmatch(i) for i in (ns,rel,path,field)) and rel in profile['schemas'][ns],
              'Unreviewed digest source')
        if type(bucket) is dict:
            check(set(bucket)=={'bucket'} and re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}',bucket['bucket']),
                  'Invalid bucket binding')
            match="o.bucket_id='"+bucket['bucket']+"'"
            # A bucket mismatch must never drop an object from the result.
            # LEFT JOIN yields a missing digest and the checks below reject it.
        else:
            check(NAME.fullmatch(bucket),'Invalid bucket identifier')
            match=f'a."{bucket}"=o.bucket_id'
        join=f'LEFT JOIN "{ns}"."{rel}" a ON {match} AND a."{path}"=o.name'
        sha=f'a."{field}"::text'
    fields=sql(prefix(token)+f"""
      SELECT json_build_object('bucket',o.bucket_id,'path',o.name,'bytes',(o.metadata->>'size')::bigint,
         'sha256',{sha},'version',o.version::text,'public',b.public)
      FROM storage.objects o LEFT JOIN storage.buckets b ON b.id=o.bucket_id {join}
      ORDER BY o.bucket_id COLLATE "C",o.name COLLATE "C";
    """)
    items=[json.loads(line) for line in fields.splitlines()]
    check(items and len({(i['bucket'],i['path']) for i in items})==len(items),'Empty or duplicate assets')
    for i in items:
        check(i['bucket'] and i['path'] and i['version'] and i['public'] is False
              and isinstance(i['bytes'],int) and i['bytes']>=0
              and re.fullmatch('[a-f0-9]{64}',i['sha256'] or ''),'Invalid private asset metadata')
    return {'version':1,'objects':items}


def capture(bundle,profile,after_export=None):
    bundle.mkdir(mode=0o700)
    try:
        with snapshot() as token:
            stage('Check source review and exported snapshot')
            discover(profile,token)
            if after_export:
                after_export()
            stage('Fingerprint rows, objects, roles and storage references')
            expected=manifest(profile,token)
            if 'definitions' in profile:
                check([r for r in expected if r[0] not in ('table','sequence')]==profile['definitions'],
                      'Source definitions changed since review')
            assets=objects(profile,token)
            write(bundle/'objects.json',assets)
            stage('Dump the reviewed namespaces at the identical snapshot')
            run('pg_dump','-w','-Fc','--strict-names','--lock-wait-timeout=15s',
                '--snapshot='+token,'-f',str(bundle/'database.dump'),
                *['--schema='+s for s in sorted(profile['schemas'])])
            # Sequences are not MVCC. Fail if a concurrent writer advanced one.
            check(manifest(profile,token)==expected,'Non-snapshot state changed')
        discover(profile)
        result={'format':1,'profile':profile,'fingerprints':expected,
                'files':{p:digest(bundle/p) for p in ('database.dump','objects.json')}}
        write(bundle/'manifest.json',result)
        return result
    except BaseException:
        shutil.rmtree(bundle)
        raise


def verify(bundle,profile):
    check(not bundle.is_symlink() and {p.name for p in bundle.iterdir()}==
          {'manifest.json','objects.json','database.dump'},'Unexpected bundle entries')
    check(all(p.is_file() and not p.is_symlink() for p in bundle.iterdir()),'Expected regular files')
    record=json.loads((bundle/'manifest.json').read_bytes())
    check(record['profile']==profile and record['format']==1,'Unreviewed profile')
    for name in ('database.dump','objects.json'):
        check(record['files'][name]==digest(bundle/name),'Archive digest mismatch')
    return record
