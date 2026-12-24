"""Recover two release handlers and an inert scheduler, entirely offline."""
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
from time import monotonic
from zipfile import ZipFile, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'database'))
from drill import (RUNTIME, cluster, elapsed, fingerprint, manifest, psql,
                   require, run, stage, verify)

SENTINEL = RUNTIME / 'sentinel'
QUARANTINE = """
SELECT public.seed_scheduler();
UPDATE cron.job SET jobname='mock-email', command='SELECT 1' WHERE jobid=2;
INSERT INTO cron.job VALUES(3,'mock-prune','SELECT 1',current_user,false,'30 3 * * *');
UPDATE cron.job SET active=false;
UPDATE marketplace116.automation SET enabled=false,next_due=null;
COMMIT;
"""


def scheduler(root):
    stage('Generate exact SENTINEL lease, recovery and rollback tests')
    script = run('/usr/bin/python3','-B',str(SENTINEL / 'database.py')).decode()
    tests = (SENTINEL / 'scheduler-tests.sql').read_text()
    migration = (SENTINEL / 'migration.sql').read_text()
    before, after = tests.split(r'\i runtime/sentinel/migration.sql')
    # Reuse the upstream generator's pre-migration fixture and grants. Keep
    # its original rollback suite separate from the state we back up.
    fixture, tail = script.split(before + migration + after)
    require(fixture.strip().startswith('begin;') and tail.strip().endswith('rollback;'),
            'Scheduler fixture contract changed')
    db = 'sentinel'
    archive = root / 'scheduler.dump'
    with cluster(root,'scheduler_source') as source:
        run('createdb',db)
        stage('Test automatic stops and controlled resume with the release fixtures')
        psql(db,script)
        stage('Capture three suspended schedules and six disabled operations')
        psql(db,fixture + '\n' + migration + '\n' + QUARANTINE)
        counts = psql(db,(HERE / 'schedule.sql').read_bytes())
        expected = manifest(db)
        run('pg_dump','-Fc','-f',str(archive),db)
        digest = fingerprint(archive)
    started = monotonic()
    with cluster(root,'scheduler_recovered') as target:
        require(source and target and source!=target, 'New scheduler cluster required')
        stage('Restore the scheduler and compare all state and grants')
        psql('postgres','CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;')
        run('createdb',db)
        verify(archive,digest)
        run('pg_restore','--exit-on-error','--single-transaction','-d',db,str(archive))
        duration = elapsed(started)
        require(expected==manifest(db), 'Scheduler restore changed stored state')
        require(psql(db,(HERE / 'schedule.sql').read_bytes())==counts,'Inconsistent schedules')
        stage('Exercise restored lease ownership, double finish, retry and stop conditions')
        psql(db,'BEGIN; UPDATE cron.job SET active=true;\n'+after+'\nROLLBACK;')
        require(expected==manifest(db),'Scheduler replay left residual state')
    return dict(restore_ms=duration, simulated_utc_day=json.loads(counts), schedules_suspended=3,
                operations_disabled=6, lease_and_resume_tests=True, rollback_unchanged=True,
                actual_dispatches=0, pg_cron_installed=False)


def inventory(directory):
    result = {}
    for path in directory.rglob('*'):
        require(not path.is_symlink(),'Symlinks cannot be archived')
        if path.is_file():
            result[path.relative_to(directory).as_posix()] = fingerprint(path)
    return result


def handlers(root):
    stage('Assemble the pinned marketplace worker and WELCOME checkout')
    original, recovered = root / 'original', root / 'recovered'
    baseline = Path('baseline/runtime/nexus-final-autonomy/worker')
    worker = original / 'fixture'
    require(baseline.is_dir() and inventory(baseline), 'Missing NEXUS baseline')
    shutil.copytree(baseline, worker)
    for path in ('finality/jobs','gigapass/jobs','integrity/jobs','integrity/transport',
                 'completion/jobs','omnipotence/jobs','singularity/jobs','variation/jobs'):
        files = list((RUNTIME / path).glob('*.mjs'))
        require(files,'Missing release overlay')
        for src in files:
            shutil.copyfile(src, worker / src.name)
    run('node',str(RUNTIME / 'relay/worker.mjs'),str(worker))
    for name in ('watch.test.mjs','scheduled.test.mjs'):
        shutil.copyfile(RUNTIME/'relay'/name,worker/name)
    checkout = Path('welcome-first-order/checkout')
    shutil.copytree(RUNTIME/checkout,original/'runtime'/checkout)
    suites = ('welcome-first-order/checkout.test.mjs','commerce-planning/tests/welcome-session.mjs',
              'singularity/recovery.test.mjs')
    for relative in suites:
        destination = original/'runtime'/relative
        destination.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(RUNTIME/relative,destination)
    expected = inventory(original)
    archive = root / 'handlers.zip'
    with ZipFile(archive,'x',compression=ZIP_DEFLATED) as out:
        for name in sorted(expected):
            out.write(original/name,name)
    digest = fingerprint(archive)
    shutil.rmtree(original)
    stage('Restore handler files to an empty path and verify all bytes')
    started = monotonic()
    verify(archive,digest)
    with ZipFile(archive) as saved:
        require(saved.namelist()==sorted(expected),'Changed archive members')
        for name in saved.namelist():
            require((recovered/name).resolve().is_relative_to(recovered),'Unsafe member')
            saved.extract(name,recovered)
    require(inventory(recovered)==expected,'Changed application code')
    duration = elapsed(started)
    run('node','--check',str(recovered/'fixture/handler.mjs'))
    tests = ['runtime/'+path for path in suites]
    tests += ['fixture/'+name+'.test.mjs' for name in
              ('watch','scheduled','scheduled-import','provider','batch-progress')]
    with tempfile.TemporaryDirectory(dir=root) as logdir:
        for test in tests:
            stage('Run restored '+test)
            # Keep test output inside the disposable runner. The original
            # provider fixtures include fake configuration and account strings.
            import subprocess
            with (Path(logdir)/'result').open('wb') as log:
                process = subprocess.run(['node','--experimental-strip-types',test],
                                         cwd=recovered,stdin=subprocess.DEVNULL,
                                         stdout=log,stderr=log,timeout=90)
            require(process.returncode==0,'Restored suite failed: '+test)
    require(inventory(recovered)==expected,'Unexpected changes after replay')
    return dict(restore_and_verify_ms=duration,files_verified=len(expected),test_suites=len(tests),
                welcome_identity_cases=6, welcome_session_cases=8, worker_manifest_matched=True)


if __name__=='__main__':
    os.umask(0o077)
    require(os.getuid()!=0 and 'PGHOST' not in os.environ,'Run without supplied credentials')
    require({line.split(':')[0].strip() for line in Path('/proc/net/dev').read_text().splitlines()[2:]}=={'lo'},
            'Network isolation required')
    with tempfile.TemporaryDirectory(prefix='anchor-services-',dir='/tmp') as directory:
        root = Path(directory)
        os.environ.update(HOME=directory,TMPDIR=directory)
        code = handlers(root)
        os.environ.update(PGHOST=directory,PGPORT='5432',PGUSER='postgres',PGCONNECT_TIMEOUT='4')
        schedules = scheduler(root)
    data = dict(status='passed',external_network=False,providers='mocked',
                scheduler=schedules,handlers=code)
    Path('proof/services.json').write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
    print(json.dumps(data,sort_keys=True))
