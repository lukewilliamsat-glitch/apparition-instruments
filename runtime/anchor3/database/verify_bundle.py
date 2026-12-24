"""Offline structural preflight after authenticated unsealing. Never executes dump SQL."""
from pathlib import Path
import argparse
import json
import os
import re
import shutil
import sys

from archive import (HERE,Rejected,check,discover,manifest,objects,run,snapshot,
                     sql,verify)
from capture import private
sys.path.insert(0,str(HERE.parent/'storage'))
from objects import validated


def preflight(bundle,review):
    record=verify(bundle,review)
    expected=record['fingerprints']
    required={ns+'.'+table for ns,tables in review['schemas'].items() for table in tables}
    tables=[r for r in expected if r[0]=='table']
    check(len(tables)==len(required) and {r[1] for r in tables}==required,'Incomplete table manifest')
    if 'definitions' in review:
        check([r for r in expected if r[0] not in ('table','sequence')]==review['definitions'],
              'Unapproved definitions')
    inventory=validated(json.loads((bundle/'objects.json').read_bytes()))
    check(len(inventory['objects'])==next(r[2] for r in tables if r[1]=='storage.objects'),
          'Unexpected object inventory')
    path=str(bundle/'database.dump')
    # Reading TOC and rendering a full SQL script to /dev/null exercise the
    # complete archive without making a connection or exposing SQL.
    toc=run('pg_restore','--list',path)
    check(sum(' TABLE DATA ' in line for line in toc.splitlines() if not line.startswith(';'))==len(tables),
          'Incomplete dump TOC')
    run('pg_restore','--exit-on-error','--file=/dev/null',path)
    return expected,inventory


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--review',type=Path,required=True)
    parser.add_argument('--bundle',type=Path,required=True)
    parser.add_argument('--restored-socket',type=Path)
    args=parser.parse_args()
    check(os.getuid()!=0 and {s.split(':')[0].strip() for s in Path('/proc/net/dev').read_text().splitlines()[2:]}=={'lo'},
          'Unprivileged, disconnected container required')
    pgdir=Path(shutil.which('pg_restore')).resolve().parent
    os.environ.clear()
    os.environ.update(PATH=f'{pgdir}:/usr/bin:/bin',LANG='C.UTF-8',TZ='UTC')
    check(re.search(r'\b17\.6\b',run('pg_restore','--version')),'Expected PostgreSQL 17.6 tools')
    private(args.review)
    private(args.bundle,folder=True)
    profile=json.loads(args.review.read_bytes())
    check(profile['approved'] is True and profile['definitions'],'Review required')
    expected,inventory=preflight(args.bundle,profile)
    if args.restored_socket:
        sock=args.restored_socket
        private(sock,folder=True)
        check(sock.is_absolute() and ',' not in str(sock),'Local socket required')
        os.environ.update(PGUSER='postgres',PGDATABASE='postgres',PGPORT='5432',PGHOST=str(sock),
                          PGOPTIONS='-c default_transaction_read_only=on -c search_path=pg_catalog',
                          PGCONNECT_TIMEOUT='4')
        check(sql("SELECT current_setting('listen_addresses')='' AND inet_server_addr() IS NULL;")=='t',
              'Isolated target required')
        with snapshot() as token:
            discover(profile,token)
            check(manifest(profile,token)==expected and objects(profile,token)==inventory,
                  'Restored target mismatch')
        print('Restored target and private inventory match the reviewed capture.')
    else:
        print('Offline archive checks passed. Restore and application checks remain outstanding.')


if __name__=='__main__':
    try:
        main()
    except Rejected as exc:
        raise SystemExit(str(exc))
    except Exception as exc:
        raise SystemExit('Preflight stopped: '+type(exc).__name__)
