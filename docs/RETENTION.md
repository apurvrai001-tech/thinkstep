# Session retention and cleanup

TASK19B5 applied the aggregate function and provisioned separate restricted Redis ACL identities for the [automated retention architecture](AUTOMATED-RETENTION.md). The GitHub workflow is still unpublished/disabled and its secrets are not installed. The commands below are retained for explicitly authorized recovery and evidence. Recurring manual cleanup is no longer the operating model. No hosted purge has been run.

Current TASK19B2 status: dedicated restricted login is provisioned, private TLS connection configured, hosted read-only preflight PASS, encrypted recovery updated/verified. No hosted deletions have been authorized or performed. Name primary/backup operators and approve the first cleanup window before use. TASK19B1 absence findings below are historical.

The existing database behavior remains authoritative. A session expires 30 minutes after creation under the database clock, including completed sessions. Expiry immediately prevents new reservation and replay. Physical rows remain until cleanup. Provider work holds no database transaction open. Leases last at most 45 seconds and end by session expiry.

reserve_turn/reserve_v2 locks the parent before the request. A live processing lease returns busy. A subsequent reservation recovers expired leases, records lease_expired/retryable for displaced keys and fences the previous owner. fail_turn releases the live lease and records failure without consuming a learner turn. No background lease-recovery worker is needed. A session that expires during a call cannot be committed by the old worker.

purge_expired(integer) is the existing SECURITY DEFINER function with fixed search_path, expiry-index access, ordered 1–1,000-session batches and FOR UPDATE SKIP LOCKED. It deletes only parents whose expires_at is at or before statement_timestamp. Cascades remove requests, attempts, hint/understanding/recommendation/provider metadata, encrypted replay envelopes, v2 turn_history and solution_permits. Published content and exercise solutions are separate from session cleanup. A delete trigger additionally protects unexpired parents.

The retention role has the purge function only. Runtime cannot purge; retention cannot start a run or read/delete base tables. The TypeScript retention repository validates limits 1–1,000 and returned count before committing. connectRetentionRepository uses a separate certificate-verified pool, pinned fresh host and thinkstep11_retention_login. Never use runtime, policy or owner credentials for operational cleanup.

## Prepared single-batch execution

work/retention/cleanup.sql calls the existing function once with 100 sessions. It requires the dedicated login, sets 3-second statement, 1.2-second lock and 5-second idle-transaction timeouts, then commits. It makes no schema changes. Each invocation terminates the client connection. No hosted invocation was performed during this task.

Once the owner has authorized hosted deletion and configured an owner-private PostgreSQL service named thinkstep-retention with the accepted hostname/database, dedicated login and certificate verification, execute with an existing compatible psql client:

```sh
PGSERVICE=thinkstep-retention psql -X -w -v ON_ERROR_STOP=1 -f work/retention/cleanup.sql
```

Store the connection settings outside Git with the existing private configuration practices. Configure sslmode=verify-full and the appropriate trusted root certificate. Supply the password through the existing private password file, never command arguments or terminal output. The command prints the deleted-session count only, plus transaction command tags. TASK19B2 stores THINKSTEP_RETENTION_DATABASE_URL only in the operator-private connection.env, separate from the unchanged publication runtime. There is no host psql installation; the already cached client image remains available. No cleanup was performed. An approved operator can equivalently execute the same transaction through an existing certificate-verified client authenticated as the retention login.

Run at most five invocations (500 parents) per owner cleanup window. Continue only if a batch fills 100, stop on a smaller count or error, and review a full five-batch backlog before further work. This bounds each transaction and owner window without keeping a worker or database connection alive. A zero result can mean locked expired rows were skipped; it is not proof that a concurrent database has no backlog.

## Simplest operating strategy

Reuse owner-triggered short cleanup windows for attended live operation. Run a bounded cleanup window every five minutes as required by the existing retention target. After closing the last run, arrange a final owner cleanup window after its last 30-minute session expiry, within the existing 15-minute purge-lag target. Close the connection after each batch and let existing compute autosuspend normally. No continuous worker, database extension, pg_cron, new scheduler or deployment is needed for attended testing.

Manual execution does not guarantee the target when the owner is absent. Before unattended live service, explicitly approve who or which existing execution mechanism will meet the same cadence and backlog handling. Do not silently extend retention or claim a new purge SLA. A five-minute schedule can repeatedly wake database compute; avoid installing perpetual polling solely for an inactive demo.

After a lost cleanup acknowledgement, re-execution remains safe for eligible expired rows. The returned count can differ, so do not sum uncertain counts as exact distinct deletions. Do not use session cleanup to touch Redis quota/acceptance counters, replay budgets, or provider configuration.

Before restored data serves traffic, reapply the existing expiry gate and purge expired restored sessions under approved retention access. Database recovery history can retain copies after logical deletion. Content-only backup and recovery/key-retirement policy remain governed by the existing owner decisions; this task changes no provider backup setting or key custody.

## Verification and remaining activation requirements

Seven targeted isolated PGlite checks executed the actual checked-in 001/002 SQL and typed repository. Six existing/extended checks passed for expired capabilities, history/permit cascade, active parent protection, retryable/sticky failure, expired-lease replacement and old-worker fencing, bounded expiry ordering, invalid limits and repeated purge. A separate check executed cleanup.sql twice under a synthetic retention login, rejected the wrong identity and preserved a live row. Its initial harness used a single-statement query method for a multi-statement script; switching that fixture execution to the engine's script API resolved the harness limitation.

These TASK18E2 results are real SQL checks in an isolated WASM database. Docker was unavailable at that task boundary. TASK19B1 below completes the pending native multi-connection evidence. Temporary fixtures were local only. No hosted database connection or deletion occurred.

TASK19B1 read-only hosted metadata found the existing retention group but no dedicated retention login. Remaining steps are separate owner approval for that restricted login, private TLS connection configuration, first hosted cleanup authorization and attended cleanup responsibility. If unattended service is requested, approve execution timing and backlog escalation separately. Native multi-connection verification is now complete; do not repeat it as an activation prerequisite. No application schema or scheduling redesign is required.

## TASK19B1 verified status

Six focused native checks PASS on cached PostgreSQL 17.12, using the actual 001/002 SQL in a disposable localhost-only database. Two independent retention connections perform overlapping bounded transactions: worker 2 skips worker 1's uncommitted deletes, deletes distinct eligible rows and does not wait. An explicitly locked oldest row is skipped; a locked-only backlog can return 0 and drains after release. Rollback restores eligibility; repeated drain returns0. Live parents survive, including direct-delete trigger protection. The actual cleanup.sql rejects the administrative identity, accepts the dedicated login and remains idempotent. Runtime cannot purge and retention cannot read base sessions or start runs. The read-only connection preflight also passes under the restricted login and rejects admin. Existing cascade/lease evidence is reused, not broadly repeated.

Docker Desktop was initially stopped. The existing installed app and cached image were used; no image pull, software install, hosted fixture or new service was needed. The temporary test container was stopped/removed. The new native runner never loads dotenv, binds only 127.0.0.1, generates synthetic test-only credentials in memory and removes its container in finally. Reproduce only if implementation changes:

```sh
THINKSTEP_RETENTION_NATIVE_TEST=1 node work/retention/native-concurrency.mjs
```

A narrow hosted BEGIN READ ONLY metadata check confirmed:

- thinkstep11_retention exists as a restricted NOLOGIN group, can execute purge_expired(integer), cannot start runs or read/delete session tables, and has no superuser/create-role/create-database/bypass-RLS rights.
- thinkstep11_retention_login is ABSENT. No existing membership or publication retention URL is configured. A nonexistent login cannot be authenticated; hosted dedicated-login verification remains pending.
- Runtime cannot purge. Existing purge is SECURITY DEFINER with search_path=pg_catalog, thinkstep_candidate, pg_temp.
- The diagnostic client-to-Neon TLS connection was encrypted and certificate-authorized. Backend pg_stat_ssl reportedfalse behind the service proxy; that backend field is not used as client TLS proof.

No hosted purge, schema/role change, password creation/reset, learner-content query, quota operation or generation occurred. Historical allocations/debit179 are untouched. The existing role/function design is sufficient; a dedicated authentication identity must be configured under separate authorization.

## Exact remaining owner actions

1. Name the primary operator and backup/contact, permitted attended intake window, and coverage through the last session's expiry/drain. Before public intake, explicitly authorize hosted deletion using the existing function. Neither this document nor TASK19B1 authorizes it.
2. COMPLETED in TASK19B2: owner approved and provisioned the dedicated LOGIN mapped ONLY to the existing retention group. Do not repeat CREATE ROLE or reset its password. The following SQL records its privilege attributes for recovery review only. Do not make the group LOGIN, reuse runtime/admin credentials for cleanup, or change the function/grants. Under the existing private owner administrative workflow, the separately authorized change is:

```sql
CREATE ROLE thinkstep11_retention_login LOGIN INHERIT
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT thinkstep11_retention TO thinkstep11_retention_login
  WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;
```

Neon rejects client-prehashed passwords, including psql's \password output; see [Neon role password requirements](https://neon.com/docs/manage/roles). TASK19B2 used the already accepted runtime/policy provisioning mechanism: bind the password over verified direct TLS to a temporary SECURITY INVOKER helper, verify existing logging/nested-statement safeguards, create/grant transactionally and drop the helper. No password-bearing top-level SQL/editor history or terminal arguments were used. The real password is in the new encrypted recovery package. No existing runtime/admin/provider credential was changed.

3. Use a compatible existing psql client. There is no host psql in the present workspace environment; the cached PostgreSQL 17.12 image can supply the client without installation or a persistent database/container. Prepare owner-only files OUTSIDE Git using a secure editor, directory 0700/files 0600. Store connection metadata in pg_service.conf, password in pgpass, and the approved CA trust bundle in root.crt. Use the verified fresh pooled hostname/database, not a guessed/private endpoint copied from a document.

Example service file (placeholders only; adapt CA path for the selected client):

```ini
[thinkstep-retention]
host=<OWNER-VERIFIED-POOLED-NEON-HOST>
port=5432
dbname=thinkstep
user=thinkstep11_retention_login
sslmode=verify-full
sslrootcert=/run/thinkstep-retention/root.crt
connect_timeout=5
application_name=thinkstep-retention
```

pgpass has one exact host/port/database/user/password entry, no broad wildcard or administrator password. Follow libpq escaping for colons/backslashes. Populate it privately; do not print it to verify. Keep this operator-only directory separate from runtime configuration and Vercel. If using connectRetentionRepository instead, privately set THINKSTEP_RETENTION_DATABASE_URL with the same approved pooled target/dedicated login; it additionally pins the host/database and forces certificate verification. No application import/runner or new service is required for psql cleanup.

4. Run read-only preflight after the login/configuration exists. It checks the authenticated current identity, membership restrictions, privilege separation and purge's fixed search path; it does not call purge or inspect learner content. For the existing cached Docker client, from the publication root with private files in ~/.config/thinkstep-retention:

```sh
docker run --rm --pull=never \
  --mount "type=bind,src=$HOME/.config/thinkstep-retention,dst=/run/thinkstep-retention,readonly" \
  --mount "type=bind,src=$PWD/work/retention,dst=/work/retention,readonly" \
  --env PGSERVICEFILE=/run/thinkstep-retention/pg_service.conf \
  --env PGPASSFILE=/run/thinkstep-retention/pgpass \
  --env PGSERVICE=thinkstep-retention \
  --entrypoint psql postgres:17.12-bookworm \
  -X -w -v ON_ERROR_STOP=1 -f /work/retention/check-connection.sql
```

This client creates no database and publishes no port; files are mounted read-only. Existing Docker must be running. The configured certificate path matches this mount. With host psql use appropriate host CA paths and private PGSERVICEFILE/PGPASSFILE settings instead. Require the constant preflight success message and exit 0; stop on authentication, TLS, pin or privilege failure. Do not substitute admin or disable TLS verification. TASK19B1 could not authenticate an absent login. TASK19B2 subsequently authenticated the dedicated pooled TLS login and executed this exact read-only SQL through the existing pg client; PASS. The Docker/psql command is prepared for the operator and was not rerun against hosted data in TASK19B2.

5. Only after separate hosted-cleanup approval, use the same command with final file changed to /work/retention/cleanup.sql. Alternatively use the original PGSERVICE psql command above from an existing securely configured client. One invocation = one 100-parent transaction; invoke sequentially at most 5 times, continuing only after a full 100, stopping on a smaller count or error. Close the client each time. No background loop, new scheduler or long-lived connection.

6. During attended intake, schedule manual windows every 5 minutes. After intake closes, KEEP that cadence through the next 30 minutes; perform the final drain by 30–35 minutes after the last possible session creation. Waiting 30 minutes with no intervening cleanup could exceed the 15-minute lag target for earlier sessions. Record UTC start/end, successful count/exit status and any sanitized SQLSTATE in owner-private operations notes. Arrange primary/backup handover before coverage lapses; keep intake closed if no operator is available.

A small/zero batch can hide locked rows. For backlog/oldest-age verification or escalation, the owner may use the EXISTING administrative read-only workflow separately; do not widen retention privileges or use admin for cleanup:

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '3s';
SELECT count(*) AS expired_sessions,
  coalesce(max(extract(epoch FROM (statement_timestamp()-expires_at))),0)::bigint AS oldest_expired_seconds
FROM thinkstep_candidate.tutor_sessions WHERE expires_at<=statement_timestamp();
ROLLBACK;
```

If lag exceeds 900 seconds, a cleanup window errors, five full batches leave backlog, or lock-only zeros persist, notify the named owner, close live intake and review locks/backlog through existing read-only access. Do not launch unbounded batches or bypass the active-row guard. A lost cleanup acknowledgement may be retried under the existing deletion approval because the function is idempotent; do not sum uncertain counts as exact unique deletions. Redis quota records are never cleanup targets. Unattended public live remains blocked until existing execution coverage is separately approved.

## TASK19B2 provisioning evidence and operator boundary

Owner-authorized SQL created thinkstep11_retention_login with LOGIN/INHERIT, no superuser/create-role/create-database/replication/bypass-RLS attributes. Its sole membership is thinkstep11_retention with INHERIT true, SET false, ADMIN false. Direct authentication confirms current_user=session_user=the dedicated login. Existing cleanup function, application schema and runtime permissions are unchanged; runtime still cannot purge. The hosted connection preflight passed and no purge function was invoked.

An initial client-SCRAM-verifier attempt returned XX000 and rolled back; role absence was confirmed before proceeding. Neon officially requires the password value, not a client hash. Reused the existing accepted parameter-bound temporary-helper path after checking SCRAM-at-rest, statement/error/parameter/duration/sample/audit/auto-explain and nested-statistics logging safeguards. Temporary helper was dropped before commit. All checks passed and no raw SQL/errors/passwords were displayed. The database has no pg_stat_statements view, so a separate retained-query-content scan was unavailable; this is not reported as a completed scan. No extension/logging setting was installed or altered.

Operator-private ~/.config/thinkstep-retention contains connection.env, pg_service.conf, pgpass and root.crt, directory0700/files0600. Actual pooled connection with that credential/CA passed encrypted, certificate-authorized TLS and dedicated identity/least-privilege preflight. Application .env.local and separate owner file are byte-unchanged; no retention credential is deployed to Vercel. The existing recovery key now protects a fresh offdevice-19B2 encrypted package including these four files and current runtime/admin material, with independent verification and no off-device upload. See RECOVERY.md. Do not share contents as confirmation.

Remaining owner responsibility: name primary and backup/contact before intake, confirm both can access the private operator connection safely, explicitly approve first hosted purge, and run the attended cadence/bounds described above. Continue through the30-minute tail and final drain; close intake/escalate on missing coverage, lag>15minutes, persistent locks, five full batches or errors. Off-device package/key separation and retrieved-copy confirmation remain pending. No scheduled job or unattended coverage is implied by a working login. Historical allocations/debit179 are untouched.
