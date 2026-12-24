# ANCHOR II • isolated recovery rehearsal

This drill exercises a pinned public website release, synthetic commercial databases, synthetic accounts and test workers. The workflow has read-only repository permissions. It runs only on the dedicated rehearsal branch. Its receipts are evidence of specific tests. A green run does not certify a current encrypted production backup or a recovery time for the whole service.

* [Website](site/) checks release 50 against its archive and file manifest. The browser check explicitly accounts for three known defective fallback images. Rebuilt thumbnails remain separate review artifacts. Treat the current release as degraded until a clean release passes without exceptions.
* [Database](database/) exercises dump and restore into fresh clusters with repository SQL and generated records. A second job runs the same tests in a network-isolated PostgreSQL 17.6 container. Times exclude acquiring the runner, dependencies and private backups.
* [Identity](identity/) uses disposable accounts and tests access controls after restoration.
* [Services](services/) uses isolated fixtures and mock providers. There is no live provider reconciliation or queue replay.

Keep private snapshots, identifiers, credentials and recovery keys out of this repository and workflow. Do not connect a recovered copy to production. Before an incident cutover, independently verify an owner-approved complete backup, private object bodies, service configuration and reconciliation against authoritative external records.
