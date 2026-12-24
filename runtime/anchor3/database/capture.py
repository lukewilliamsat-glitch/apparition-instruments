"""Owner-only source reader. Never used by the synthetic drill or hosted CI."""
from pathlib import Path
import argparse
import configparser
import hashlib
import json
import os
import re
import shutil
import stat
import sys

from archive import (Rejected,PROVIDERS,capture,catalog,check,definitions,discover,
                     run,snapshot,sql,write)


def private(path,folder=False):
    path=path.absolute()
    check('..' not in path.parts and not any(i.is_symlink() for i in (path,*path.parents)),
          'Direct path required')
    st=path.stat()
    check(not st.st_mode & 0o077 and st.st_uid==os.getuid(),'Private owner permissions required')
    check(stat.S_ISDIR(st.st_mode) if folder else (stat.S_ISREG(st.st_mode) and st.st_nlink==1),
          'Invalid path type')


def setup():
    check(os.getuid()!=0,'Unprivileged account required')
    service=os.environ['PGSERVICE']
    service_file=Path(os.environ['PGSERVICEFILE'])
    password_file=Path(os.environ['PGPASSFILE'])
    for path in (service_file,password_file):
        private(path)
    check(re.fullmatch('[A-Za-z0-9_-]{1,64}',service),'Invalid service name')
    parser=configparser.ConfigParser(interpolation=None)
    parser.read(service_file)
    config=dict(parser[service])
    permitted={'host','user','port','dbname','sslmode','sslrootcert'}
    check(set(config)==permitted and config['sslmode']=='verify-full'
          and config['port']=='5432' and re.fullmatch('[a-z0-9.-]+',config['host'])
          and Path(config['sslrootcert']).is_absolute(),'Direct verified TLS service required')
    # Reconstruct libpq settings from a strict allowlist. Never allow a
    # service file to inject an endpoint fallback or override read-only mode.
    pgdir=Path(shutil.which('pg_dump')).resolve().parent
    os.environ.clear()
    os.environ.update(PATH=f'{pgdir}:/usr/bin:/bin',LANG='C.UTF-8',TZ='UTC',
                      PGHOST=config['host'],PGPORT='5432',PGDATABASE=config['dbname'],
                      PGUSER=config['user'],PGSSLMODE='verify-full',PGGSSENCMODE='disable',
                      PGSSLROOTCERT=config['sslrootcert'],PGPASSFILE=str(password_file.resolve()),
                      PGCONNECT_TIMEOUT='8',PGOPTIONS='-c default_transaction_read_only=on -c search_path=pg_catalog -c lock_timeout=10s')
    check(re.search(r'\b17\.6\b',run('pg_dump','--version')),'Expected PostgreSQL 17.6 tools')
    check(sql("""SELECT current_setting('transaction_read_only')='on' AND
          current_setting('server_version_num')='170006' AND ssl
          FROM pg_stat_ssl WHERE pid=pg_backend_pid();""")=='t','Unexpected connection')
    return hashlib.sha256(json.dumps(config,sort_keys=True).encode()).hexdigest()


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    modes=parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--inventory',type=Path)
    modes.add_argument('--review',type=Path)
    parser.add_argument('--bundle',type=Path)
    args=parser.parse_args()
    if args.inventory:
        check(not args.bundle,'Inventory only')
        private(args.inventory.parent,folder=True)
        source=setup()
        with snapshot() as token:
            observed=catalog(token)
            check(observed['version']==170006 and not observed['large_objects'],'Unsupported source')
            schemas=observed['schemas']
            proposed={'approved':False,'source':source,'roles':observed['roles'],
                      'extensions':observed['extensions'],
                      'schemas':{k:v for k,v in schemas.items() if k not in PROVIDERS},
                      'exclude':{k:v for k,v in schemas.items() if k in PROVIDERS}}
            proposed['definitions']=definitions(proposed,token)
        write(args.inventory,proposed)
        print('Private catalog proposal saved. No archive created.')
    else:
        check(args.bundle and not args.bundle.exists(),'New output directory required')
        private(args.bundle.parent,folder=True)
        private(args.review)
        profile=json.loads(args.review.read_bytes())
        check(profile['approved'] is True and profile['definitions'],'Owner review required')
        check(set(profile)-{'asset_digest_columns'}==
              {'approved','source','roles','extensions','schemas','exclude','definitions'},
              'Unexpected review fields')
        check(profile['source']==setup(),'Source service changed')
        capture(args.bundle,profile)
        print('Private capture completed. Seal and verify independently.')


if __name__=='__main__':
    try:
        main()
    except Rejected as exc:
        raise SystemExit(str(exc))
    except Exception as exc:
        raise SystemExit('Capture stopped: '+type(exc).__name__)
