# Identity recovery drill

Run `bash runtime/anchor2/identity/run.sh` from the repository root in a dedicated GitHub-hosted Ubuntu 24.04 job. The job needs the checked-out release, local PostgreSQL binaries, Python, Docker and sudo. Use no project secrets. Only the pinned Auth image and SMTP test package need to be fetched. The script rejects other runner types.

The rehearsal initializes two PostgreSQL clusters in separate private directories. Supabase Auth v2.200.0 creates the source schema, user records and email identities. A loopback mailbox accepts only two synthetic recipients. One buyer confirms, signs in and signs out before the snapshot. The other remains unconfirmed. The WELCOME migration runs against the real local Auth schema and disposable order, campaign and permission fixtures.

After stopping Auth, the job takes an in-memory PostgreSQL custom archive and shuts down the source cluster. It creates a clean destination, bootstraps roles with fresh local credentials, verifies rejection of a truncated copy, restores the intact archive transactionally and compares table contents, relation and function ownership, grants and policy definitions. PostgreSQL roles and signing secrets are provisioned separately.

The restarted Auth process has a fresh signing key. The drill expects a prior access token, an explicitly signed-out refresh token and unconfirmed password login to fail. Both original subjects must sign in with their existing passwords after confirmation, including continuation of the pending loopback confirmation. The new refresh path must work. The three grants, owner filtering, operator report, repeat-order guard and server-only eligibility are exercised before and after recovery.

The report in `proof/identity.json` contains only aggregate evidence. Timings in milliseconds separate archive creation, clean cluster bootstrap, transactional restore and Auth startup. Cold recovery starts before destination initialization and ends at the first verified password login or the last functional check. It excludes dependency downloads, source setup, dump time and provider provisioning.

These timings describe two test identities on an ephemeral runner. WELCOME functions and grants come from the release. The order policy, operator membership and JWT subject settings are test fixtures. This drill cannot certify hosted Auth configuration, production roles, external email delivery, existing customer sessions, OAuth, MFA, production signing keys, or recovery from a managed backup.
