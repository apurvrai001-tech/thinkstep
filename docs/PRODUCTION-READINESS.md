# Operational release handoff — TASK19A

TASK19F-QUOTA-ACTIVATE: production retention17 accepted; current-day production authority initialized atomically with zero baseline from accepted custody/quiet reset, allocation6RPM/50000estimated-input-TPM/100RPD, expiry2026-12-21 08:00UTC. Existing state is never reset; closed records/debit179 retained. Candidate admission passed without generation. No renewal is automatic: at expiry live admission fails closed until new reconciled authority is approved. Actual Function billing unverified; owner accepted conditional capacity estimates and deferred independent recovery verification. Earlier missing/unconfigured statuses below are historical; final publication evidence follows in STATE.md.

TASK19B5 update: the approved aggregate function is applied on the verified existing Neon database and two scoped Redis ACL identities are provisioned. The [automated retention workflow](AUTOMATED-RETENTION.md) remains unpublished/disabled, with no GitHub/Vercel secrets installed or hosted purge. First cleanup, scheduler enablement and public live activation remain separate approvals. Earlier manual rollout text below is historical preparation; recurring manual cleanup is no longer the operating model.

Functional testing is CLOSED by owner acceptance of TASK18G6. Correct reasoning completed in 5,207 ms with genuine Gemini assessment/guidance, terminal Demonstrated Understanding, zero hints and a supported summary. Reuse accepted hint, solution, replay, reset, mobile, narration and synthetic 503/504 evidence. Do not fund another functional run for this release checklist.

Known accepted limitation: the generated next step was generic duplicate-value practice, with partial personalization and weak explicit Concept Card grounding. This is deferred improvement, not a new functional release blocker. Dynamic live replies use browser-native voices; bundled Kokoro narration remains exclusive to the scripted Mock Demo. Installed-voice quality and physical dictation limitations remain documented.

All allocations are closed. Last verified project daily debit is 179 (model/app daily 19) on the Pacific day ending 2026-12-19 08:00 UTC. Preserve these counts and historical private receipts. They are historical evidence, not a reusable allocation or a baseline to copy into a future day. Missing/expired counters never establish zero usage.

## Mandatory before public live activation

| Owner action | Required completion evidence |
| --- | --- |
| Assign retention operator and connection | TASK19B2 dedicated login/private TLS connection and hosted read-only preflight PASS; native concurrency already PASS. Name primary/backup incident contacts. Authorize and verify future restricted scheduler configuration and first hosted cleanup. Respond to failed/disabled schedules or more than 15 minutes purge lag. |
| Automated cleanup coverage | TASK19B4 local implementation and focused checks PASS; TASK19B5 aggregate function and scoped Redis worker/reader identities PASS on existing hosted services. Install private GitHub/Vercel configuration later under separate approval, publish gate-off, then separately approve first hosted purge and enable scheduling. Verify scheduled/idle/backlog health, admission cutoff and measured free-tier headroom before intake. |
| Confirm independent off-device recovery | Owner transfers the latest retention-inclusive offdevice-19B2 encrypted package and existing separate key to independently protected existing destinations, retrieves both and passes checksum/no-plaintext recovery verification in RECOVERY.md. Record confirmations, never secret values. |
| Protect unpublished source and database recovery | Back up the accepted tracked AND reviewed untracked source; a Git bundle alone omits current uncommitted integration. Preserve intended Git history/tags, source manifest/checksums and a restore path. Record existing database recovery access, approved recovery-history/deletion exposure, schema/role/function migrations and published exercise/solution recovery with matching key rings. Use approved content-only backup; do not export learner sessions or quota ledgers as reusable state. |
| Prepare existing production environment | Privately install validated server-only runtime/policy connections, restricted Redis, Gemini credential, full rings/pins/exercise and admission config into the existing Vercel project's Production scope under separate authorization. Preserve existing Mock Demo RUN_STATE_SECRET. Keep live gates 0 until the final enable step. Admin/retention credentials and owner-loopback proof never belong in Vercel. |
| Own quota operation | Approve explicit hosted project allocation within existing ceilings, named reconciliation operator and expiry/rollover response. Before activation reconcile authoritative all-consumer usage/reporting lag and archive prior closed authority. The localhost acceptance record must not be reopened or used as production authority. |
| Verify hosted observability | Assign an owner for existing Vercel logs and verify current-release request events are visible during disabled-mode deployment smoke. Retain privacy-safe stage/provider/fallback/quota/admission/replay/failure events for operational review using existing free log access. Record review cadence and response; no subscription is required. |
| Authorize publication and live enablement | Approve reviewed source/file set, secret/history scan, existing repository/project/domain identities and current ready rollback deployment. Approve production credential installation, automated retention implementation/activation, ledger initialization and intake window explicitly. This document grants none of those actions. |

Emergency attended retention batch command, only after explicit hosted-deletion approval:

```sh
PGSERVICE=thinkstep-retention psql -X -w -v ON_ERROR_STOP=1 -f work/retention/cleanup.sql
```

It invokes purge_expired(100). Invoke at most five sequential batches in an approved recovery window. The scheduled worker is the primary path once activated. Backlog escalation and approved backup deletion exposure remain mandatory; native evidence is already accepted.

## Production environment manifest

Use the existing .env.example as the name manifest; values stay outside source, arguments and logs.

The app additionally needs `THINKSTEP_RETENTION_HEALTH_REST_TOKEN`, an exact-key GET-only identity for the worker-owned heartbeat. It fails closed without a fresh matching heartbeat. The GitHub worker receives its separate restricted DB/Redis secrets and pinned hosts as listed in AUTOMATED-RETENTION.md; its secrets never belong in Vercel.

- Preserve existing production RUN_STATE_SECRET for Mock Demo. Keep homepage `/` and bundled audio unchanged.
- Set THINKSTEP_ADMISSION_PROXY=vercel-direct only after verifying existing direct Vercel ingress; never set owner-loopback, THINKSTEP_OWNER_ACCEPTANCE or THINKSTEP_OWNER_RUNNER_PROOF on Vercel.
- Reuse THINKSTEP_GEMINI_PROJECT_ID, GEMINI_MODEL, GEMINI_API_KEY; THINKSTEP_RUNTIME_DATABASE_URL / THINKSTEP_POLICY_DATABASE_URL with their existing separate restricted logins; UPSTASH_REDIS_REST_URL / TOKEN; THINKSTEP_ADMISSION_HMAC_KEY.
- Include all versions/active entries of THINKSTEP_RESPONSE_KEYS, THINKSTEP_REQUEST_MAC_KEYS, THINKSTEP_HISTORY_KEYS, THINKSTEP_SOLUTION_KEYS, and matching THINKSTEP_EXERCISE_VERSION_ID plus THINKSTEP_FRESH_NEON_HOST / REDIS_HOST / EXERCISE_ID. Fresh staging remains build-enforced; do not bypass service pins or introduce another database/schema.
- THINKSTEP_GEMINI_QUOTAS must have freshly verified matching scope/limits/timestamp. THINKSTEP_QUOTA_ALLOCATION is an explicitly approved lower allocation, at most 12 RPM / 200,000 estimated input TPM / 400 RPD, further constrained by the existing 80% rule/shared limits. Last observed upstream limits were 15 / 250,000 / 500; reverify rather than assume them at activation.
- THINKSTEP_QUOTA_EPOCH must match a separately authorized valid project reconciliation ledger and existing counters. Set THINKSTEP_FRESH_QUOTA_CONFIRMED=1 only after read-back. Set THINKSTEP_LIVE_ENABLED=1 only for the final approved deployment. Missing/expired authority, expired quota verification or uncertainty blocks dispatch.

The localhost 1/1/2/17,437 envelope is NOT a public session/submission cap: owner acceptance applies only to its loopback adapter. Public traffic uses existing client/session and project-wide atomic limits. Do not describe production as protected by the closed owner budget. Every assessment/retry/guidance still needs its own charged reservation; no automatic refunds or counter refill.

Quota verification expires after 24 hours; project authority expires by its approved validUntil/Pacific boundary. Name an operator to refresh configuration/authority under approval, or keep intake closed. An approved operating window can use a shorter expiry. Gate shutdown requires an environment update and deployment; an expired ledger stops provider dispatch but is not a substitute for closing session intake and draining retention.

## Exact minimal rollout order — PREPARED, NOT EXECUTED

Existing targets: GitHub apurvrai001-tech/thinkstep, branch main; Vercel project thinkstep, team apurvrai001-techs-projects, project ID prj_7dAqS4Fe8SicS84HYLjVIRLTPx9m; public URL https://thinkstep-nine.vercel.app. Local .vercel/project.json matches the recorded project. Live Git/Vercel identity must be reconfirmed at the authorized publication checkpoint; no hosted re-audit was run in TASK19A. Git automatic deployment behavior was inconsistent in earlier receipts: inspect the actual setting before pushing, and do not create a duplicate deployment blindly.

1. Complete the mandatory operator/recovery items above. Keep live gates 0. Capture a private source snapshot containing reviewed untracked modules as well as tracked changes. After the accepted release commit exists, a bundle of HEAD and v1.0.0/v1.0.1 preserves intended history; do not bundle private Codex refs or rely on a bundle to capture uncommitted files. Confirm database/content restore instructions and key dependencies, excluding expired-session resurrection or quota rollback.
2. Record the current ready v1.0.1 production deployment ID and its SHA before any change. v1.0.1 source rollback is f8a066046737cfa78edc230d8d6645e7cd8c400e. Retain v1.0.0 at 3b383615ea8c1805804dd825d4db0ae50bc3b1f5 and deployment dpl_7TCbYSTC8fGLnrjtQy4wNpMSrt7N. Preserve competition a8fc04ca1c7e86746b1f4629d81adc8bbbcdc20c and its backup ref. Current v1.0.1 deployment ID must be captured from the existing alias, not invented.

```sh
vercel inspect https://thinkstep-nine.vercel.app --scope apurvrai001-techs-projects
```

3. Finalize one reviewed release commit from this publication worktree; exclude .env files, tmp, private receipts, backups, logs, .vercel, dependencies and generated build assets. Include accepted runtime modules, required audio, SQL recovery sources and their relevant tests/docs. Run the scoped publication/secret-history checks and ordinary build; reuse functional evidence. No force push or history rewrite. This worktree currently has no configured Git remote; use the explicit approved URL, not stale local origin/main refs. These commands are for the later authorized publication task:

```sh
git fetch https://github.com/apurvrai001-tech/thinkstep.git main
git merge-base --is-ancestor FETCH_HEAD HEAD
git push https://github.com/apurvrai001-tech/thinkstep.git HEAD:refs/heads/main
```

Stop on a non-descendant remote, conflict or failed check; integrate deliberately in the authorized task. Do not replace existing release tags. Observe the existing GitHub Foundation checks for the exact release SHA. CI failure blocks promotion.

4. Configure the existing Production environment with gates 0 and direct ingress. If pushing automatically creates a production candidate, inspect its SHA/target before reuse; keep live off throughout. Prefer staging one production build without moving the domain. Confirm the link/ID first; never use project-creation flags:

```sh
vercel deploy --prod --skip-domain --project prj_7dAqS4Fe8SicS84HYLjVIRLTPx9m --scope apurvrai001-techs-projects --yes
```

Use ordinary source build, not the temporary limited owner build or --prebuilt. Verify existing Node24/build settings and execution allowance against current service deadlines; stop on incompatibility instead of adding paid resources. Preserve all Mock Demo audio assets and signing configuration.

5. On that deployment URL perform deployment smoke only: homepage Mock Demo/onboarding, existing tutoring/board/audio/reset and mobile interaction, closed live entry/API, exact release SHA and existing structured request-log visibility. This is release compatibility verification using accepted fixtures, not another Gemini functional acceptance phase. No real provider dispatch is required. Promote only after success:

```sh
vercel promote <VERIFIED_CANDIDATE_DEPLOYMENT_ID> --scope apurvrai001-techs-projects --yes
```

Confirm the same public URL points at the reviewed candidate. Placeholders are IDs captured from the actual existing project; no guessed deployment is authorized.

6. Only after explicit live-enable approval: reconcile the then-current Pacific day and all consumers, archive closed records, atomically initialize/verify the approved production authority WITHOUT lowering existing same-day cells or reusing closed allocations. Securely set quota receipt/allocation/epoch, confirmation1 and live gate1. Build one production candidate with --skip-domain, verify configuration/target/log capture without generation, then promote that candidate only after automated retention readiness and the approved quota operating window are verified. Recheck the same public URL, unchanged Mock Demo and visible Live Tutor entry. New live learner traffic requires that separate activation authorization; no extra test generation is required by this handoff. Review real operational events as traffic occurs.
7. End the window by restoring gate0 in a reviewed deployment and let the verified retention worker drain expired sessions. On quota uncertainty, request failures or unavailable operator coverage, close intake and retain all reservations. For release rollback, restore the captured ready deployment in the SAME project, preserving its environment requirements and current Redis/database accounting:

```sh
vercel rollback <RECORDED_READY_ROLLBACK_DEPLOYMENT_ID> --scope apurvrai001-techs-projects --yes
```

Verify the public alias and Mock Demo after rollback. Rolling back code never rolls back quota cells, credentials or database state. The automated-retention release adds only the separately reviewed `003_retention_status.sql` aggregate function; do not apply unrelated DRAFT schema files to the existing database. If code rollback does not remove live exposure, explicitly restore gate0/configuration and redeploy. Keep both v1.0.1 and v1.0.0 recovery targets.

## Deferred improvements

Recommendation personalization/strict Concept Card extension alignment, natural dynamic neural narration, additional exercises, physical dictation checks and richer dashboards/alerts are deferred. Hosted log access/operator review and retention coverage themselves are mandatory. The automated retention schedule and verified fail-closed coverage are now mandatory before public live intake. The local additive aggregate-function candidate needs explicit hosted migration approval; no new service or paid resource is required.

## Verification boundary

TASK19A changed documentation only. Reviewed actual configuration gates, ingress, quota/acceptance separation, cleanup SQL, recovery instructions, Git refs and local Vercel project metadata. Installed Vercel CLI help confirms the prepared deploy/inspect/promote/rollback options. Local Git has no configured remote; no network Git command was executed. No hosted check, backup transfer, retention run, ledger operation, generation, credential install, commit, push or deployment occurred. Existing functional evidence was reused; local documentation links and whitespace were checked. Operational items remain pending until owner evidence is supplied.


## TASK19D production configuration

Existing Vercel project prj_7dAqS4Fe8SicS84HYLjVIRLTPx9m in apurvrai001-techs-projects verified by authenticated CLI after the connector returned404 for the recorded scope. Git integration apurvrai001-tech/thinkstep and main verified. Existing alias thinkstep-nine.vercel.app resolves to ready rollback deployment dpl_CM6yxxquAyocV6Wdnydbtq6LDgsb, SHA f8a066046737cfa78edc230d8d6645e7cd8c400e (v1.0.1). Public HTTPS homepage200 and Vercel response header verified with Node fetch. Python system trust-store fetch failed certificate verification; verification used Node's verified TLS instead, without disabling checks.

Configured20 Production-only variables: eleven Secret values (Gemini key, restricted runtime/policy database URLs, four key rings, application Redis URL/token, admission HMAC and separate heartbeat reader token) and nine Config values (model/project, three service/exercise pins, exercise version, live0, quota-confirmation0 and vercel-direct ingress). Existing RUN_STATE_SECRET was preserved. No owner/admin/retention-worker credentials uploaded; no Preview/Development values changed. Validated role names, host/exercise pins and ring shapes locally. Secret upload success and type/scope metadata verified; secret payloads are non-readable and were not tested through deployment/provider calls. Nonsecret values matched a private temporary production pull, immediately removed; no local .env overwrite. CLI inputs used stdin, with values/output withheld. No new credentials generated.

THINKSTEP_LIVE_ENABLED=0 and THINKSTEP_FRESH_QUOTA_CONFIRMED=0 readback PASS. GitHub THINKSTEP_RETENTION_ENABLED=0 readback PASS; workflow unpublished. Reader GET of heartbeat succeeds but heartbeat is absent, so health is unhealthy and admission must deny. No heartbeat or ledger write performed. THINKSTEP_GEMINI_QUOTAS, THINKSTEP_QUOTA_ALLOCATION and THINKSTEP_QUOTA_EPOCH are absent: do not copy closed acceptance allocations or fabricate current authority. Fresh reconciliation/configuration and approved authority initialization remain required before live activation. All historical allocations/debit179 preserved.

Owner explicitly deferred independent off-device recovery verification. Existing credential/source/history/curriculum packages and key are unchanged; Drive upload was owner-confirmed, but retrieved-copy authentication and independent key recovery remain unverified. Owner accepts risk of loss of this Mac or inaccessible/corrupt off-device copies preventing recovery of unpublished source, encrypted content or credentials. This is an accepted deferral, not a recovery PASS.

Remaining checkpoints: approved gate-off publication/deployment; hosted retention first-run/write/freshness and failure coverage verification; hosted direct-ingress spoof resistance and live-disabled API checks; hosted sanitized observability access/operator assignment; separately approved current quota reconciliation/authority/configuration and final live activation. No deployed runtime has received these newly staged environment values yet. Current public Mock Demo is still v1.0.1; homepage/alias verified, interactive retesting deferred to deployment verification. No cleanup, generation, workflow trigger, push or deployment occurred.
