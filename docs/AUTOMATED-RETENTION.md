TASK19C configuration update: all four repository Actions secrets and both pinned-host variables are now installed and metadata-verified in the existing repository. THINKSTEP_RETENTION_ENABLED is verified 0. Workflow remains unpublished; no run was triggered. Earlier pending-secret statements below are historical.

# Automated retention implementation — TASK19B4

Current production status: Neon deployment17 runs the authenticated five-minute retention worker with production mode,60-second limit and500-session bound. GitHub remains disabled. Genuine scheduled success and fresh heartbeat verified; older disabled/proposed statuses below are historical. See SCHEDULER-REPLACEMENT.md.

Current TASK19F-NEON-SCHEDULER status: the replacement Neon Function is deployed with execution0 and one disabled five-minute trigger. GitHub retention enablement is0. No hosted cleanup in this task. Use [the replacement implementation record](SCHEDULER-REPLACEMENT.md) for the current activation checkpoint; earlier GitHub scheduler activation instructions below are historical. Keep both schedulers inactive until bounded native acceptance is approved.

TASK19B4 implemented the local worker, Redis state, admission guard, candidate
aggregate migration and disabled GitHub workflow. TASK19B5 applied only the
approved aggregate function on the pinned existing Neon database and created
two restricted ACL users on the existing Upstash database. GitHub secrets,
Vercel heartbeat configuration and the scheduler are still absent. Both live
gates remain 0. The TASK19B3 comparison and design below remain the decision
record; the current activation status is at the end.

Owner requires unattended cleanup and rejects recurring manual batches. The existing privileged function, dedicated retention login, verified TLS connection and six native concurrency checks are accepted. This proposal replaces the attended-cleanup recommendation for future activation. Functional testing remains closed. No scheduler, credential, schema change, deployment or hosted purge has been installed.

## Verified scheduling options

Official limits checked December 19, 2026. These are published plan limits, not a fresh measurement of the owner's remaining service allowances.

| Option | Current free plan and delivery behavior | Suitability |
| --- | --- | --- |
| Neon `pg_cron` | Executes SQL while the database compute is active. Installing it requires changing the endpoint's database setting, restarting compute and installing the extension. Neon Free suspends after five idle minutes. | Reject. A suspended compute can miss cleanup, and keeping it awake defeats the compute budget. [pg_cron](https://neon.com/docs/extensions/pg_cron) |
| Neon Function Triggers | Minute-level schedules wake separately from Postgres. Free Functions allow 1M invocations, 10 active and 400 waiting capacity-hours per project/month. Deliveries can be duplicated or out of order, and retries can continue for up to 72 hours. | Technically viable, but requires a new deployed Function and trigger. Neon injects owner connection URLs by default, so both pooled and direct administrator URLs must be demonstrably absent or replaced with the restricted identity. Additional resources and credential setup would require approval. [Schedule](https://neon.com/docs/compute/functions/triggers/schedule), [delivery](https://neon.com/docs/compute/functions/triggers/overview), [plan](https://neon.com/docs/introduction/plans), [injected environment](https://neon.com/docs/compute/functions/environment-variables) |
| Vercel Cron / Schedules | Hobby legacy Cron permits one daily run per job with hour-scale jitter. The newer Schedules beta permits 15-minute intervals, 15-minute jitter and 5,000 scheduled/manual runs per team/billing period. | Reject. Neither meets five minutes. Five-minute continuous polling alone requires 8,640 runs in 30 days. [Cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing), [Schedules limits](https://vercel.com/docs/schedules/limits) |
| GitHub Actions | Five-minute minimum, standard hosted runners free in the existing public repository. Scheduled workflows use the default branch. Busy queues may delay/drop runs and inactivity can disable the schedule after 60 days. | Recommended within existing resources. Start on non-hour-boundary minute 2, every five minutes. Temporary failures recover on subsequent runs. No local machine is needed. Long-term schedule disablement still requires owner intervention. [Scheduling](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |

GitHub Actions is the smallest operational addition. A five-minute cadence is a target; none of the three free options guarantees physical deletion within a hard 15-minute deadline during scheduler/provider outages. Failing closed limits additional retained sessions during a coverage failure but cannot delete existing rows while services are down. The 60-day GitHub rule means permanent hands-off operation on an inactive portfolio repository cannot be promised. Routine monitoring and occasional schedule re-enablement are account operations, not recurring manual cleanup. If the owner requires an indefinitely running schedule without occasional account maintenance, separately consider the Neon Function Trigger option on the same project, with both injected database credentials constrained and the same idle/health logic. Do not deploy both primary schedulers.

## Recommended design

One scheduled GitHub workflow on existing `apurvrai001-tech/thinkstep` default branch, running a small worker with the current retention login against the existing Neon database. Reuse Redis for a small independent retention state; live admission uses its freshness. Reuse the existing SQL function and transaction limits. The worker continues even when live Gemini is turned off, including after the last session's expiry. Mock Demo does not use this system.

### Free-tier compute budget

Neon Free provides 100 CU-hours/project/month and suspends idle compute after five minutes. At 0.25 CU, a database kept active for 30 days consumes 180 CU-hours. Even a fast no-op SQL poll every five minutes may keep the database warm. This conflicts with the approved free-tier budget. [Neon plans](https://neon.com/docs/introduction/plans)

Use a Redis-only tick when the database is known empty. Each new session must atomically mark cleanup required BEFORE database creation. This includes failed or ambiguous starts. Keep cleanup due through the maximum start execution deadline plus the 30-minute session lifetime and a safety margin (proposed 40 minutes with a verified start execution limit of 60 seconds). Clear the pending state only after a database emptiness check and a version comparison proving that no newer start reservation was made. Idle ticks avoid waking Neon. Unknown state, expired records or a restore require conservative database reconciliation. Never infer an empty database from absent Redis data or a zero purge count.

At five-minute frequency, 8,928 scheduled ticks in a 31-day month. Four chargeable Redis operations each would be 35,712 commands even if idle; account for Lua internal commands, locks, failure retries and learner admission independently. Recheck actual usage during the initial gate-off observation period. Upstash's Free allocation is 500,000 commands/month. Preserve the existing 80% quota review threshold and headroom for final cleanup. If continuous learner demand keeps Neon active, the idle optimization alone cannot make full-time public AI free. Set an approved automatic intake window or lower capacity before activation if actual use requires it. No billing upgrades or API tokens with account-level permissions are needed for this proposal. [Upstash limits](https://upstash.com/docs/redis/overall/billing)

### Worker and admission contract (proposed)

- `.github/workflows/retention.yml`: `schedule: '2-59/5 * * * *'`, `workflow_dispatch` for owner recovery, default-branch/main and repository identity checks, standard `ubuntu-latest`, `permissions: contents: read`, `concurrency.group: thinkstep-retention-production`, `cancel-in-progress: false`, `timeout-minutes: 3`. Pin any required actions to reviewed immutable commits. Install existing locked dependencies without exposing secrets to install steps, then execute the worker with its individual secrets. Disable checkout credential persistence. Avoid PR/fork triggers, caches/artifacts containing secrets and automatic repository writes. Schedule delays are handled using actual current time, not replaying missed slots. [GitHub concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency), [secure workflows](https://docs.github.com/en/actions/reference/security/secure-use).
- `work/retention/run.mjs`: use existing `pg`, the tested `cleanup.sql` transaction and restricted pooled TLS connection; check target pin, authenticated role and expected grants. Reuse `check-connection.sql` at initial setup. Each run calls `purge_expired(100)` at most five times (500 parents), stops on fewer than 100 rows or error, and closes the connection in `finally`. Keep 3-second SQL statement, 1.2-second lock and 5-second idle-in-transaction limits. Bound connection and whole worker execution to 60 seconds. Existing `FOR UPDATE SKIP LOCKED` and active-session trigger remain authoritative. Retry only at a subsequent tick or authorized manual dispatch; a lost acknowledgement cannot result in refund or an unbounded loop.
- Add a proposed minimal read-only `thinkstep_candidate.retention_status()` function to return only whether any session exists, whether expired sessions remain, and oldest expiry lag in seconds, using the existing `expires_at` index. No row IDs or content. Use the existing schema owner, fixed `search_path`, `SECURITY DEFINER`, revoke PUBLIC execution, grant only the existing retention group. This narrow additive function is needed because `purge_expired(100)` can return zero while locked expired rows remain, and the retention login has no base-table reads. Present exact migration/grants and obtain schema approval before applying. Reuse the purge unchanged.
- `lib/server/admission/retention.ts` plus a small shared server-only state contract: two new keys within the existing `thinkstep:staging15b1:{v1}:retention:` namespace (state and worker lease). State records version, last healthy tick, last confirmed DB check, pending/idle, latest potential expiry horizon, failure/backlog status and a fencing revision. Use Redis TIME, atomic GET/PSETEX/EVAL and a 24-hour storage TTL renewed only by validated updates. Missing or malformed state requires recovery; freshness is a separate 10-minute threshold. No state can change project/model daily quota keys or acceptance budgets. Acquire a 120-second worker lease with unique owner/fencing token before touching DB. Every update verifies lease ownership, valid revision and current time. Retain partial failure counters only as operational metadata. A lost worker lease stops further batches and prevents stale health/idle acknowledgements. Existing SQL still protects concurrent deletions.
- The scheduler's state update is atomic with the idle check. For pending work, acquire lease, capture the latest start revision/horizon, purge, and read status. Mark healthy only after successful bounded cleanup with no remaining expired rows. Remain pending while any session or possible in-flight start exists. Transition to idle only when no session exists, horizon elapsed and start revision unchanged. A successful known-idle tick refreshes scheduler health without a database call. If a state is absent/uncertain, reconcile with live starts blocked, waiting out the verified maximum in-flight start time before validating an empty state. On restore invalidate idle proof and repeat this recovery. Old deployments capable of untracked session starts must be closed before enabling the scheme.
- In `connectAdmission` wire these checks into existing start, submit and per-provider-dispatch paths. Before `repo.startSession`, require healthy coverage and atomically record a pending horizon and revision. Never create a session after a failed/unacknowledged marker. Bound the start route duration to 60 seconds and verify this is enforced on hosted production; no delayed creation beyond the reserved horizon. Fresh submits and every Gemini dispatch must also pass freshness, preserving existing lease and quota checks. Existing exact persisted replay can remain read-only, and an already admitted call may finish under its existing lease without extending session lifetime. The current code admits starts without retention coverage and has no protection against stale scheduling, so this is a release blocker for unattended live mode. Add sanitized `retention_unavailable` admission reason/status 503 to existing health/event handling, without changing tutoring policy or Mock Demo mode.
- If cleanup fails, max batches leave expired rows, oldest expiry reaches 15 minutes, or coverage becomes uncertain, mark unhealthy immediately when Redis is available. If the worker disappears or Redis publication fails, the last success becomes stale at 10 minutes. New live starts, fresh submissions, retries and further provider dispatches fail closed. Next successful scheduled cleanup and confirmed healthy state restore retention admission automatically; existing independently approved quota/credential gates remain authoritative. Cleanup continues regardless of intake state. A suspended/disabled workflow must be re-enabled by its owner, because no scheduler running means no automatic recovery. Do not create dummy commits or broaden credentials to defeat inactivity limits.

### Secret custody and alerts

Use the existing restricted retention login, currently backed up in offdevice-19B2. Install only its connection plus nonsecret pins/CA, and a narrowly scoped worker Redis REST identity on the existing database, into GitHub Actions secrets/variables under a later approval. The new Redis identity is limited to retention-specific keys and GET/PSETEX/EVAL/TIME, to be verified in a future synthetic compatibility check. This is a separate restricted credential, not a new Redis database or shared runtime quota token. The existing runtime Redis token already covers the approved prefix; verify the new keys match the existing ACL before using it. Never give the workflow Gemini, HMAC, database owner, runtime/policy, deployment or GitHub repository-write credentials. Use secret values in process environment only; no shell trace, raw SDK errors, secret-bearing args, query text, payloads, or cache. Protect default-branch/workflow review and owner write access. Keep backup material and all credential values outside Git; update encrypted recovery for any future new scoped credential. [Upstash scoped REST tokens](https://upstash.com/docs/redis/features/restapi)

Emit only structured numeric counts, status, bounded duration, lag and failure categories into GitHub job summaries/logs and existing application health events. Enable GitHub failed-run notifications for the owner/backup through existing notification preferences. A missed run may produce no notification, so live checks independently enforce freshness. Confirm logs are visible and no private data present. An owner remains responsible for service health, expiration of quota evidence, disabled schedules, security incidents and backup recovery; manual cleanup is unnecessary during healthy operation. [GitHub notifications](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)

## Exact implementation and activation sequence (pending approval)

1. Review/approve this decision and the minimal additive status-function contract. Implement only the local worker, retention state scripts, admission guard, proposed migration and disabled workflow, with the existing resources and package manager. Keep live gates off.
2. Targeted synthetic/native verification: idle tick makes zero DB connections, active tail drains without new traffic, start/idle race and crash/unknown acknowledgement, missing state, stale/failed heartbeat, Redis permission loss, concurrent worker and stale fencing, locked oldest/zero count and full 500-row backlog, database failure and next successful tick recovery, quota/replay preservation and Mock Demo isolation. Reuse accepted native concurrency and functional evidence; verify only new paths. No real Gemini call.
3. After separate configuration/publication authorization, confirm current free-tier usage and existing GitHub/Vercel/project identity. Install restricted worker configuration without exposing other credentials. Apply reviewed status-function migration to existing database only after approval. Publish normal descendant with scheduler disabled by an explicit enable variable, require CI/build/secret scan, verify hosted read-only status/preflight and gate-off admission. Preserve existing public URL and rollback target.
4. After separately approved hosted deletion, enable workflow and run one bounded cleanup, verify job summary, no expired rows/locked backlog and heartbeat. Observe scheduled ticks and recovery with intake off, including an idle interval without database wake; measure actual compute and command usage. Require at least one real scheduled success and evidence of the planned health gate before activating live. Existing protected API must deny with no current health. Do not simulate a successful cleanup by stamping a timestamp. If needed, measure a longer bounded gate-off observation window without another learner/provider call.
5. After the already-required production activation and fresh quota reconciliation approval, allow public Live Tutor only while retention coverage is healthy and existing quota authority valid. Existing historic daily debit 179 and all earlier allocation receipts are preserved independently of the current Pacific day. Continue automatic cleanup if provider quota expires or intake closes, and drain through the 30-minute tail. On rollback use a known gate-off deployment, keep the worker operational until all sessions are drained, then disable it only if intentionally retiring live intake.

No scheduled jobs, roles, secrets, keys, migrations, hosted deletions, provider calls, quota updates or releases were created by TASK19B3. Full unattended availability is conditional on the accepted best-effort schedule and observed free-tier headroom.

## Implemented local contract and verification

The candidate additive migration is `work/schema-first/postgres/task19b4/003_retention_status.sql`.
It grants the existing retention group aggregate-only access. No learner row,
capability or content is returned. `work/retention/run.mjs` runs at most five
100-parent transactions, uses the same 3s statement/1.2s lock/5s idle limits,
and exits within 60 seconds. It checks the dedicated role and both function
grants before the first purge. It queries aggregate status even after a zero
batch, so locked expired rows and a full 500-row backlog cannot be marked
healthy. GitHub job output contains only outcome, counts, duration and lag.

`work/retention/state.mjs` is the exact atomic Redis protocol. An app start
increments a revision and records a 40-minute potential-expiry horizon before
`startSession`. The start route declares a 60-second maximum. A worker holds a
120-second unique lease; its result is ignored if a start advanced the
revision. An absent state waits one full minute with intake closed before
reconciliation; with five-minute scheduling this takes at least two ticks.
An idle tick updates heartbeat using Redis alone and never opens Neon. A
database failure or confirmed expired backlog removes the heartbeat. A
missing run naturally expires the last healthy heartbeat after 10 minutes.
Only a successful clean aggregate check can restore it. Exact replay remains
ahead of fresh admission and does not consume a provider reservation.

The heartbeat uses a **third key** `thinkstep:retention-health:{v1}:heartbeat`
outside the existing app ACL prefix. This is a deliberate refinement of the
two-key proposal: a compromised app Redis token cannot write worker health.
The app receives a separate GET-only token for that exact key. The worker
receives a separate token scoped to all three keys and only GET, PSETEX, DEL,
TIME and EVAL. App checks compare the worker-key timestamp with the atomic
state acknowledgement. Never give the workflow the app Redis token or Gemini,
HMAC, owner/policy DB, deployment or repo-write credentials. The worker's
database URL and CA stay in GitHub Secrets, not workflow arguments or logs.
The worker accepts the existing private retention URL shape with only
`sslmode=verify-full`; it supplies the pinned host, role and CA to `pg`
explicitly. Private URL metadata was checked locally without displaying the
credential or host value.

The workflow is `.github/workflows/retention.yml`. The two action SHAs were
resolved against their v4.2.2/v4.4.0 tags; checkout does not persist credentials.
It runs only on existing repository `main` with
`THINKSTEP_RETENTION_ENABLED=1`, uses read-only repository permission,
three-minute job timeout and a non-cancelling concurrency group. No job is
enabled by adding this file locally. Scheduled runs can be delayed/dropped;
GitHub may disable schedules after 60 days of repository inactivity. Existing
GitHub failed-run notifications plus the app's `retention_denial` event are the
free health indicators. A dropped schedule may have no GitHub failure log;
the 10-minute admission cutoff independently detects it. Operator response to
disabled scheduling and provider outage remains necessary.

Focused offline evidence: 63 admission/dispatch/live-config regression tests passed;
six native Redis 7 checks exercised exact Lua for missing state, idle tick,
missing worker proof, concurrent start/worker fencing, backlog closure and next-tick recovery;
four native PostgreSQL 17.12 checks exercised the aggregate grant, zero-row
locked backlog and later drain under existing schema. Typecheck and scoped
lint passed. These do not establish hosted ACL compatibility, scheduled
delivery, hosted cleanup, true free-tier headroom or public live readiness.

At 31 days the cron expression schedules 8,928 ticks. A healthy idle tick
uses one EVAL with Redis TIME, three GETs and two PSETEXs (plus the outer EVAL
accounting if charged separately): about 53,568–62,496 chargeable operations
before app admission, active cleanup, retries and provider quota traffic.
Compare the **measured** Upstash billable count with its 500,000/month free
allowance and preserve the existing 80% review threshold. Idle ticks make zero
database connections, allowing Neon scale-to-zero. Continuous active intake
can still exceed Neon Free 100 CU-hours/month; a 0.25 CU compute active for
30 days uses 180 CU-hours. Lower the approved intake window if observed use
cannot fit free headroom. No hard five-minute delivery guarantee exists.

## Exact remaining activation steps — separately authorized

1. Review the local source, focused checks and candidate migration. Keep both
   live gates 0. Do not apply `003_retention_status.sql` until owner approval
   for the existing Neon schema change. The old deployment must be gate-off
   before trusting idle-state reconciliation, because its starts are unmarked.
2. On the existing Upstash database, create the restricted worker token for
   the state/lease/heartbeat keys and the separate exact-key GET-only heartbeat
   reader. Verify actual EVAL internal-command ACL behavior with isolated
   synthetic keys and denial of heartbeat writes by the app token. No token
   creation or hosted test was done in TASK19B4. Add new credentials to the
   existing encrypted recovery package and independently confirm off-device
   recovery without showing values.
3. After publication authorization, install GitHub Secrets
   `THINKSTEP_RETENTION_DATABASE_URL`, `THINKSTEP_RETENTION_CA_PEM`,
   `THINKSTEP_RETENTION_REDIS_URL`, `THINKSTEP_RETENTION_WORKER_REST_TOKEN` and
   nonsecret pinned host variables. Keep `THINKSTEP_RETENTION_ENABLED=0`.
   Install only `THINKSTEP_RETENTION_HEALTH_REST_TOKEN` in the existing Vercel
   Production environment for app heartbeat reads. Keep the existing runtime
   Redis and database identities separate. Verify existing repo/project and
   normal descendant publication/CI/rollback under its own approval.
4. Apply the reviewed aggregate migration through the existing schema owner
   only after explicit schema approval. Run the restricted read-only preflight
   and verify `retention_status()` access, base-table denial and TLS pins.
   No hosted purge was authorized by TASK19B4.
5. Obtain explicit first hosted deletion/scheduler-enable approval. Set the
   GitHub enable variable to 1, observe a real scheduled run and its sanitized
   summary. Unknown state takes two ticks to reconcile. Confirm active/backlog
   drain, idle Redis-only tick, 10-minute missed-run denial, app event visibility
   and measured Neon/Upstash usage with intake off. A failure can recover on
   the next successful tick; disabled schedules need an owner to re-enable.
6. Complete independent off-device/source/database recovery and production
   configuration/observability requirements. Public Live Tutor still needs
   separate fresh project quota reconciliation/allocation and gate-on approval.
   Mock Demo remains credential-free. Keep the worker running after intake
   closes until all sessions expire and the verified state returns idle.

## TASK19B5 hosted setup evidence and next checkpoint

Applied only `003_retention_status.sql` through the existing pinned direct TLS
owner connection. The restricted pooled retention login's read-only check
confirmed SECURITY DEFINER, fixed search path, schema owner, aggregate-only
three-field result and EXECUTE grant. Runtime and PUBLIC cannot execute it;
an actual session-row SELECT under the retention login returned 42501. No
cleanup function was invoked and no learner row/content was returned.

On the existing pinned Upstash database, created `thinkstep19b5_worker` with
exact state/lease/heartbeat keys and GET/PSETEX/DEL/TIME/EVAL only, and
`thinkstep19b5_reader` with exact heartbeat GET only. Positive read-only
probes passed for worker GET/EVAL/TIME and reader GET. Worker quota-key GET,
reader state GET, reader heartbeat PSETEX, both users' ACL access, app token
heartbeat GET and app token read-only Lua heartbeat access were all denied.
No production retention key was written or deleted. The temporary Standard
admin token was removed after setup. New restricted tokens live only in the
operator-private 0600 files `~/.config/thinkstep-retention/redis-worker.env`
and `redis-reader.env`; no value was printed or added to `.env.local`.

The latest `~/.local/share/thinkstep-recovery/offdevice-19B5` encrypted
package contains eight private files, including both new Redis identities.
The same independent recovery key is excluded. Authenticated recovery,
byte-exact restore, permissions, bad-tag rejection, overwrite refusal and
manifest checksums passed locally. No off-device transfer has been made.

GitHub secret installation is not available in this session: the local `gh`
CLI is unauthenticated and the connected GitHub tool has no Actions secret
write operation. Owner steps, **after separate publication/configuration
approval**, in existing `apurvrai001-tech/thinkstep` → Settings → Secrets and
variables → Actions:

1. Add repository **secrets** `THINKSTEP_RETENTION_DATABASE_URL` from the
   private `connection.env`, `THINKSTEP_RETENTION_CA_PEM` from `root.crt`,
   and `THINKSTEP_RETENTION_REDIS_URL` plus
   `THINKSTEP_RETENTION_WORKER_REST_TOKEN` from `redis-worker.env`. Use the
   existing repository only. Do not add the worker token to Vercel or put
   secrets in GitHub variables, logs or source.
2. Add repository **variables** `THINKSTEP_FRESH_NEON_HOST` and
   `THINKSTEP_FRESH_REDIS_HOST` from the already verified nonsecret pins.
   Set `THINKSTEP_RETENTION_ENABLED=0`. The workflow's job condition stays
   false until a separately approved first hosted cleanup/enablement.
3. Under a separate existing-project Production configuration approval, add
   only `THINKSTEP_RETENTION_HEALTH_REST_TOKEN` from `redis-reader.env` to
   Vercel, keeping `THINKSTEP_LIVE_ENABLED=0` and quota confirmation 0.
   Verify the app token still cannot read/write the heartbeat and the
   reader cannot write it. Then perform the separately approved gate-off
   publication and first scheduled-run observation before public intake.

The worker's hosted PSETEX/DEL execution and real scheduled timing remain
unverified because this task forbids hosted deletions, retention-state writes,
push and deployment. Keep the worker disabled; do not infer active cleanup
from the function or token provisioning alone.


## TASK19C GitHub configuration verified

Owner completed CLI authentication. Repository identity and admin access verified before configuration. Four successful secret uploads were followed by secret-name metadata verification; GitHub does not return secret values. Both pinned-host variables were read back and matched private validated configuration; THINKSTEP_RETENTION_ENABLED read back as 0. No workflow run or hosted cleanup was requested.

The full local root.crt bundle exceeded GitHub secret size limits (HTTP422). Extracted the existing trusted issuing root into private github-root.crt (1,940 bytes, mode0600), then verified the intended pinned database using that certificate, full hostname/certificate verification and SELECT1 in a read-only transaction. Used this minimal PEM for THINKSTEP_RETENTION_CA_PEM. Original CA bundle is unchanged and retained in encrypted recovery; the minimal certificate is derivable from it. Other secret inputs are unchanged. No credential values were printed or placed in command arguments; gh received values via stdin. No new key or credential was generated.


## TASK19F bounded activation stopped — mandatory evidence unavailable

Owner approved bounded retention activation. Enabled existing GitHub variable and dispatched published workflow at51a1cdc. Run50542772351 SUCCESS: reconcile_wait, deleted0, batches0, oldestExpiredSeconds0, duration316ms. Worker atomically created its fenced reconciliation state/lease, proving that initial write path. This expected first-run wait is NOT healthy cleanup. Read-only verification: state unhealthy, no heartbeat; reader and application PSETEX heartbeat attempts both denied (no heartbeat modified). Full worker settle/DEL/heartbeat publication, scheduled success and hosted backlog recovery remain unverified. No learner rows were deleted.

Mandatory quota reconciliation blocked: no authenticated gcloud/ADC available; Chrome Apple Events JavaScript is disabled; no current authoritative project usage or defensible unobserved-usage bound obtained. Historical daily debit179 is retained as history, not assumed current-day consumption. No quota counter/allocation initialized, renewed, refunded or reset. Production quota receipt/epoch/allocation remain absent. Neon detailed consumption endpoint returned403 (Launch+); project metadata is not a fresh usage meter. GitHub public standard hosted runners remain free under official billing docs, but current Neon/Redis free-tier headroom not proven. No paid API or plan enabled.

Stopped activation on these mandatory blockers and restored THINKSTEP_RETENTION_ENABLED=0, verified readback. Only one manual dispatch occurred; no scheduled run observed. Live/quota-confirmation0 verified via private temporary production pull then removed; /live404. Existing v1.1 candidate deployment/public Mock Demo unchanged. The old19D helper expected alias to still be v1.0.1 and rejected changed rollback identity; no mutation resulted; explicit current gate verification used instead. Full live-mode forwarded-address ingress acceptance remains pending; previous gate-off503/spoof and403-origin checks do not establish live-mode trust. No live enablement, release/tag, push, deployment, Gemini generation or new features. Existing v1.0.1 rollback retained.

Minimum next actions: authenticated read-only current Google project/model quota and usage access with reporting watermark/lag or defensible quiet/reset boundary; authoritative existing Neon/Redis free-tier usage evidence; resume separately bounded retention observation through first reconciliation, scheduled success and backlog/heartbeat evidence; then controlled hosted ingress acceptance before any live activation. Independent off-device verification remains owner-deferred. Changed local STATE.md, SECURITY.md, DECISIONS.md and docs/AUTOMATED-RETENTION.md; no source change or publication.
