"""Offline database trial. No external source or destination is accepted."""
import argparse
from contextlib import contextmanager
import json
import os
import re
from pathlib import Path
import tempfile
from time import monotonic

from archive import (Rejected,SLOTS,capture,check,discover,manifest,ms,objects,
                     run,sql,stage,verify,write)
from fixture import PROBE, ROLES, fixture, profile, seed
from verify_bundle import preflight


@contextmanager
def cluster(root,name):
    stage('Provision '+name)
    data=str(root/name)
    run('initdb','-D',data,'-U','postgres','--auth-local=trust','--auth-host=reject',
        '--locale=C.UTF-8','--encoding=UTF8','--data-checksums')
    with (Path(data)/'postgresql.conf').open('a') as stream:
        stream.write(f"""
listen_addresses=''
unix_socket_directories='{root}'
unix_socket_permissions=0700
timezone='UTC'
plpgsql.check_asserts=on
max_locks_per_transaction=256
log_error_verbosity=verbose
""")
    run('pg_ctl','-D',data,'-l',str(root/(name+'.log')),'-w','start')
    try:
        check(sql("""SELECT current_setting('listen_addresses')='' AND
         current_setting('server_version_num')='170006' AND current_setting('data_checksums')='on'
         AND current_setting('plpgsql.check_asserts')='on';""")=='t','Expected socket-only PostgreSQL 17.6')
        yield sql('SELECT system_identifier FROM pg_control_system();')
    finally:
        run('pg_ctl','-D',data,'-m','fast','-w','stop')


def refuses(task,expected):
    try:
        task()
    except Rejected as exc:
        check(str(exc)==expected,'Unexpected refusal')
    else:
        raise Rejected('Negative case accepted')


def produce(root,bundle):
    with cluster(root,'source') as source:
        stage('Seed synthetic application and managed namespaces')
        sql(seed())
        sql(PROBE)
        check(objects(profile())==fixture()[0],'Synthetic fixture mismatch')
        stage('Check the reviewed private bucket and asset digest join')
        sql('''CREATE TABLE specimen115b.asset AS
               SELECT name AS path,metadata->>'sha256' AS sha256 FROM storage.objects;
               INSERT INTO storage.buckets VALUES('empty',false);''')
        mapped=profile()
        mapped['schemas']['specimen115b'].append('asset')
        binding={'bucket':fixture()[0]['objects'][0]['bucket']}
        mapped['asset_digest_columns']=['specimen115b','asset',binding,'path','sha256']
        check(objects(mapped)==fixture()[0],'Reviewed asset lookup mismatch')
        binding['bucket']='empty'
        refuses(lambda:objects(mapped),'Invalid private asset metadata')
        sql("DROP TABLE specimen115b.asset; DELETE FROM storage.buckets WHERE id='empty';")
        stage('Reject an extra namespace and an extra table')
        sql('CREATE SCHEMA unreviewed;')
        refuses(lambda:discover(profile()),'Schema or table review required')
        sql('DROP SCHEMA unreviewed; CREATE TABLE public.unreviewed(i int);')
        refuses(lambda:discover(profile()),'Schema or table review required')
        sql('DROP TABLE public.unreviewed;')
        def concurrent_commit():
            sql('UPDATE public.slot_001 SET gross=gross+7 WHERE id=1;')
            check(sql('SELECT net FROM public.control_total;')=='292','Concurrent write missing')
        t=monotonic()
        record=capture(bundle,profile(),concurrent_commit)
        duration=ms(t)
    return source,record,duration


def test_integrity(bundle):
    stage('Check refusal of a damaged archive')
    with (bundle/'database.dump').open('r+b') as f:
        f.seek(100)
        previous=f.read(1)
        def put(value):
            f.seek(100)
            f.write(value)
            f.flush()
        try:
            put(bytes([previous[0]^1]))
            refuses(lambda:verify(bundle,profile()),'Archive digest mismatch')
        finally:
            put(previous)


def exercise(root,bundle,independent):
    report={}
    source=None
    if not independent:
        source,original,report['capture_ms']=produce(root,bundle)
        test_integrity(bundle)
    record=verify(bundle,profile())
    if not independent:
        check(original==record,'Manifest changed')
    stage('Preflight archive inventory and decode without executing SQL')
    expected,assets=preflight(bundle,profile())
    t=monotonic()
    with cluster(root,'restored') as target:
        check(target and source!=target,'Different cluster required')
        stage('Restore all namespaces and privileges in one transaction')
        sql(ROLES)
        archive=str(bundle/'database.dump')
        ddl=run('pg_restore','--schema-only','--file=-',archive)
        if re.search(r'^CREATE SCHEMA "?public"?;',ddl,re.MULTILINE):
            sql('DROP SCHEMA public;')  # Empty initdb namespace in this fresh cluster only.
        try:
            run('pg_restore','-w','--verbose','--exit-on-error','--single-transaction',
                '-d','postgres',archive)
        except Rejected:
            codes=re.findall(r'ERROR:\s+([A-Z0-9]{5}):',(root/'restored.log').read_text())
            if codes:
                stage('Synthetic restore SQLSTATE '+codes[-1])
            raise
        report['restore_ms']=ms(t)
        stage('Verify database and cross-check the restored private object inventory')
        discover(profile())
        actual=manifest(profile())
        if actual!=expected:
            # Print category counts only. No table names, hashes or data.
            from collections import Counter
            def tally(rows):
                return Counter(json.dumps(row,separators=(',',':')) for row in rows)
            for label,first,second in [('before',expected,actual),('after',actual,expected)]:
                changed=tally(first)-tally(second)
                categories=Counter(json.loads(key)[0] for key in changed.elements())
                stage(label+' unmatched: '+json.dumps(categories,sort_keys=True))
            raise Rejected('Restored fingerprint mismatch')
        check(objects(profile())==assets==fixture()[0],
              'Storage manifest divergence')
        sql(PROBE)
        check(manifest(profile())==expected,'Replay altered recovered data')
        stage('Detect a same-count penny change and an added privilege')
        sql('UPDATE public.slot_001 SET gross=gross+1 WHERE id=1;')
        changed=manifest(profile())
        check([r[:3] for r in changed if r[0]=='table']==[r[:3] for r in expected if r[0]=='table']
              and changed!=expected,'Missed data drift')
        sql('UPDATE public.slot_001 SET gross=gross-1 WHERE id=1; GRANT SELECT ON public.slot_001 TO anon;')
        check(manifest(profile())!=expected,'Missed privilege drift')
        sql('REVOKE SELECT ON public.slot_001 FROM anon;')
        check(manifest(profile())==expected,'Failed to undo mutations')
        report['restore_and_verify_ms']=ms(t)
    groups={r[0]:r[1] for r in expected if r[0] not in ('table','sequence')}
    tables=[r for r in expected if r[0]=='table']
    check(len(tables)==177 and all(r[2]>0 for r in tables) and groups['function']==338 and groups['policy']==172,
          'Unexpected object counts')
    return dict(report,status='passed',server_version_num=170006,source='synthetic',external_network=False,
                application_namespaces=len(SLOTS),application_table_namespaces=25,application_tables=172,
                managed_tables=5,rows=sum(r[2] for r in tables),objects=groups,storage_objects=61,
                fresh_cluster=True,archive_preflight=True,state_and_privileges_match=True,replay_unchanged=True,
                equal_count_drift_detected=True,privilege_drift_detected=True,
                separate_restore=independent,**({} if independent else dict(exported_snapshot=True,
                concurrent_commit_excluded=True,changed_archive_rejected=True,scope_expansion_rejected=True)))


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--bundle',type=Path)
    mode.add_argument('--restore',type=Path)
    args=parser.parse_args()
    check(os.getuid()!=0 and not any(k.startswith('PG') for k in os.environ),'Clean environment required')
    check({line.split(':')[0].strip() for line in Path('/proc/net/dev').read_text().splitlines()[2:]}=={'lo'},
          'Network isolation required')
    with tempfile.TemporaryDirectory(prefix='anchor3-',dir='/tmp') as directory:
        os.environ.update(HOME=directory,TMPDIR=directory,PGHOST=directory,PGUSER='postgres',PGPORT='5432',
                          PGDATABASE='postgres',PGCONNECT_TIMEOUT='4')
        root=Path(directory)
        result=exercise(root,args.restore or args.bundle or root/'bundle',bool(args.restore))
    Path('proof').mkdir(exist_ok=True)
    write(Path('proof')/('restore.json' if args.restore else 'database.json'),result)
    print(json.dumps(result,sort_keys=True))


if __name__=='__main__':
    try:
        main()
    except Rejected as exc:
        raise SystemExit(str(exc))
    except Exception as exc:
        raise SystemExit('Drill stopped: '+type(exc).__name__)
