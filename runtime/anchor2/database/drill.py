"""ANCHOR II. Ephemeral, disconnected, synthetic PostgreSQL archive drill."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from contextlib import contextmanager
from time import monotonic

HERE = Path(__file__).resolve().parent
RUNTIME = HERE.parent.parent
DATABASES = ('omnipotence', 'ironclad_v', 'horizon_ci')
PHASE = 'isolation'
TIMINGS = {}


def require(cond, msg):
    if not cond:
        raise RuntimeError(msg)


def stage(name):
    global PHASE
    PHASE = name
    print(name, flush=True)


def run(*command, data=None):
    result = subprocess.run(command, input=data, stdin=None if data is not None else subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=150)
    if result.returncode:
        # Surface a source location and the leading diagnostic only. In
        # particular do not print the failing SQL body or any copied rows.
        error = result.stderr.decode('utf8', 'replace').splitlines()
        lines = [s for s in error if 'ERROR:' in s or 'error:' in s or 'FATAL:' in s]
        hint = (lines or error or ['failed'])[0][:156]
        raise RuntimeError(f'{PHASE}: {command[0]}: {hint}')
    return result.stdout


def psql(db, script):
    return run('psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', '-',
               data=script.encode() if isinstance(script, str) else script)


def batch(db, *paths):
    psql(db, b'\n'.join((RUNTIME / (s+'.sql')).read_bytes() for s in paths))


def files(folder, *names):
    return [folder + '/' + name for name in names]


def populate():
    for db in DATABASES:
        run('createdb', db)
    stage('Seed commerce, refund, packaging, receipts, sales projection and review records')
    db = 'omnipotence'
    batch(db, *files('omnipotence','fixture','commerce','refunds','regression'))
    batch(db, *files('pooling','fixture','pool','test'))
    batch(db, *files('singularity','setup','release'), 'variation/release',
          'transcendence/financial','singularity/tests','variation/tests',
          *files('transcendence','setup','counted','writer','tests'))
    batch(db, *files('eternity','setup','weighted','stock','inventory','financial','tests',
                     'review-fixture','reviews','review-tests','reviews','review-tests'))
    stage('Seed IRONCLAD manufacturing, stock, movement history and admin grants')
    batch('ironclad_v', *files('foundry','fixture','storage'), 'ironclad3/fixture',
          *files('ironclad5','fixture','storage','rollback','storage','check'))
    stage('Seed HORIZON, signed fee, label, refund, replay and SENTINEL cases')
    db = 'horizon_ci'
    batch(db, *files('vanguard','fixture','prior','auto-ad-prior','migration'),
          'vanguard-batch/migration', *files('horizon','fixture','prior','dependencies'))
    for area, preparation in [
            ('horizon', []), ('horizon-labels',['horizon-labels/fulfilment-fixture']),
            ('horizon-refunds', files('horizon-refunds','prior-plan','fixture')),
            ('sentinel-queue', files('sentinel-queue','fixture','prior'))]:
        if preparation:
            batch(db, *preparation)
        for phase in ['migration','rollback','migration']:
            psql(db,b'BEGIN;\n'+(RUNTIME / area / (phase+'.sql')).read_bytes()+b'\nCOMMIT;')
        # Run the pre-refund suite before seeding the extra revision on
        # DEMO-5. The original receipt gate counts exactly two revisions.
        if area == 'horizon-labels':
            batch(db,'horizon/check')
            batch(db,'horizon-labels/check')
        if area in ('horizon-refunds','sentinel-queue'):
            batch(db,area+'/check')


@contextmanager
def cluster(root, name):
    data = root / name
    stage('Initialise '+name+' cluster')
    run('initdb', '-D', str(data), '-U', 'postgres', '--auth-local=trust', '--auth-host=reject',
        '--encoding=UTF8', '--locale=C.UTF-8','--data-checksums')
    with (data / 'postgresql.conf').open('a') as f:
        f.write(f"""
listen_addresses = ''
unix_socket_directories = '{root}'
unix_socket_permissions = 0700
timezone = 'UTC'
plpgsql.check_asserts = on
""")
    run('pg_ctl', '-D', str(data), '-l', str(root / (name+'.log')), '-w', 'start')
    try:
        require(psql('postgres', "SELECT current_setting('listen_addresses')='' AND "
                     "current_setting('plpgsql.check_asserts')='on' AND current_setting('data_checksums')='on';").strip() == b't',
                'Expected socket-only cluster with assertions and checksums')
        yield psql('postgres', 'SELECT system_identifier FROM pg_control_system();').strip()
    finally:
        run('pg_ctl', '-D', str(data), '-m', 'fast', '-w','stop')


def roles():
    # Each source fixture needs only these non-login roles. Do not copy
    # bootstrap users, password material, elevated grants or memberships.
    names = psql('postgres', """SELECT rolname FROM pg_roles
    WHERE rolname <> 'postgres' AND rolname NOT LIKE 'pg_%' ORDER BY rolname;""").splitlines()
    require(names == [b'anon',b'authenticated',b'service_role'], 'Unexpected fixture roles')
    return b''.join(b'CREATE ROLE ' + name + b' NOLOGIN;\n' for name in names)


def manifest(db, before=''):
    data = psql(db,before.encode()+(HERE/'manifest.sql').read_bytes())
    return [json.loads(line) for line in data.splitlines()]


def counts(rows):
    answer = {'tables':0,'rows':0,'populated_tables':0,'sequences':0}
    for row in rows:
        if row[0]=='table':
            answer['tables']+=1
            answer['rows']+=row[2]
            answer['populated_tables']+=int(row[2]>0)
        elif row[0]=='sequence':
            answer['sequences']+=1
        else:
            answer[row[0]]=row[1]
    require(answer['rows'] and answer['populated_tables'] and answer.get('function'), 'Empty sample')
    return answer


def probes(db):
    psql(db,(HERE / (db+'.sql')).read_bytes())
    if db == 'horizon_ci':
        batch(db, 'sentinel-queue/check')


def fingerprint(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(path, digest):
    if fingerprint(path) != digest:
        raise ValueError('Archive checksum mismatch')


def elapsed(t):
    return round((monotonic() - t)*1000)


def drill(root):
    os.environ.update(PGHOST=str(root),PGPORT='5432',PGUSER='postgres',
                      PGCONNECT_TIMEOUT='4', HOME=str(root), TMPDIR=str(root))
    archives = {db: root/(db+'.dump') for db in DATABASES}
    expected, digests, report = {}, {}, {}
    with cluster(root,'source') as source:
        populate()
        stage('Verify baseline business outcomes before dumping')
        for db in DATABASES:
            probes(db)
            expected[db] = manifest(db)
            report[db] = counts(expected[db])
        stage('Create archives and capture required roles')
        t = monotonic()
        rolefile = root/'roles.sql'
        rolefile.write_bytes(roles())
        digests['roles'] = fingerprint(rolefile)
        for db,path in archives.items():
            run('pg_dump','--format=custom','--file',str(path),db)
            digests[db] = fingerprint(path)
            report[db]['archive_bytes'] = path.stat().st_size
        TIMINGS['dump_ms'] = elapsed(t)
    # Source is stopped and inaccessible throughout recovery. No API can
    # supply a different archive or choose an existing server as target.
    stage('Reject a single byte of archive corruption before invoking restore')
    tampered = root/'corrupt.dump'
    data = bytearray(archives['omnipotence'].read_bytes())
    data[len(data)//2] ^= 1
    tampered.write_bytes(data)
    try:
        verify(tampered, digests['omnipotence'])
    except ValueError:
        pass
    else:
        raise RuntimeError('Accepted damaged archive')

    started = monotonic()
    with cluster(root,'recovered') as target:
        require(source and target and source != target,'Fresh cluster required')
        TIMINGS['provision_ms'] = elapsed(started)
        stage('Restore fixture roles and three independent archives')
        restore = monotonic()
        verify(rolefile, digests['roles'])
        psql('postgres',rolefile.read_bytes())
        for db,path in archives.items():
            t = monotonic()
            verify(path, digests[db])
            run('createdb',db)
            run('pg_restore','--exit-on-error','--single-transaction','--dbname',db,str(path))
            report[db]['restore_ms'] = elapsed(t)
        TIMINGS['restore_ms'] = elapsed(restore)
        t = monotonic()
        for db in DATABASES:
            stage('Compare before-image and restored data in '+db)
            actual = manifest(db)
            if actual != expected[db]:
                mismatch = next((a[0] for a,b in zip(actual,expected[db]) if a!=b),'object count')
                raise RuntimeError(db+' restoration mismatch in '+mismatch)
            stage('Re-run assertions and compare state after replay in '+db)
            probes(db)
            require(manifest(db)==expected[db],db+' replay altered recorded state')
        stage('Detect same-count, one-penny financial drift')
        # Connection closes without committing, so the detection test is undone.
        db = 'omnipotence'
        changed = manifest(db,"BEGIN; UPDATE public.orders SET total_pence=total_pence+1 WHERE external_reference='example2';\n")
        require(counts(changed)==counts(expected[db]) and changed!=expected[db], 'Missed financial drift')
        require(manifest(db)==expected[db], 'Drift simulation was not rolled back')
        TIMINGS['verification_ms'] = elapsed(t)
        TIMINGS['provision_to_verified_ms'] = elapsed(started)
        version = psql('postgres','SHOW server_version_num;').strip()
        return dict(status='pass', source='synthetic fixtures only', server_version_num=int(version),
                    fresh_cluster=True, external_network=False, cron_installed=False,
                    changed_archive_rejected=True, equal_count_drift_detected=True,
                    state_and_privileges_match=True, replay_unchanged=True,
                    databases=report, **TIMINGS)


if __name__ == '__main__':
    os.umask(0o077)
    require(os.getuid()!=0 and not os.environ.get('PGHOST'),'Run without existing credentials')
    require({line.split(':')[0].strip() for line in Path('/proc/net/dev').read_text().splitlines()[2:]}=={'lo'},
            'Network isolation required')
    with tempfile.TemporaryDirectory(prefix='anchor-db-',dir='/tmp') as directory:
        proof = drill(Path(directory))
    stage('PASS isolated commerce restoration, fixtures removed')
    Path('proof/database.json').write_text(json.dumps(proof,indent=2,sort_keys=True)+'\n')
    print(json.dumps(proof,sort_keys=True))
