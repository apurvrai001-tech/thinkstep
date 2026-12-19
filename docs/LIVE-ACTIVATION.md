# Local live integration and activation requirements

Current handoff: functional testing is closed after TASK18G6. Follow [TASK19A operational release checklist](PRODUCTION-READINESS.md) for pending blockers and production sequence. Earlier containment/acceptance steps below are historical; do not repeat them or reopen closed allocations. Last verified daily debit179 is preserved. Recommendation personalization is a known deferred limitation.

The local implementation keeps THINKSTEP_LIVE_ENABLED off by default. The public / route remains Mock Demo. With that flag explicitly set on a local test server, onboarding offers Live Tutor at /live. The gate alone does not establish backend readiness.

## Configuration

The .env.example lists all server-only names. Reuse the accepted pooled runtime and policy connections, four distinct key rings, published exercise, Redis credentials and admission HMAC. The solution key version must match the existing published solution. Keep THINKSTEP_FRESH_STAGING=1, which remains build-enforced.

Set approved target pins in THINKSTEP_FRESH_NEON_HOST, THINKSTEP_FRESH_REDIS_HOST and THINKSTEP_FRESH_EXERCISE_ID. Live configuration validates the database hostname, restricted login, database, Redis URL and exercise ID against those pins. The owner must verify target provenance before supplying them.

THINKSTEP_GEMINI_PROJECT_ID and GEMINI_MODEL must match THINKSTEP_GEMINI_QUOTAS. That JSON retains the existing source, tier, verifiedAt, projectId, model and limits contract. Verification expires after 24 hours. THINKSTEP_QUOTA_ALLOCATION is an explicit JSON budget with rpm, inputTpm and rpd. Its ceilings are 12 RPM, 200,000 input TPM and 400 RPD, further reduced by 80% of verified limits and any shared project limits. THINKSTEP_QUOTA_EPOCH identifies the reconciled ledger epoch. THINKSTEP_FRESH_QUOTA_CONFIRMED=1 remains necessary, together with a real ledger. THINKSTEP_ADMISSION_PROXY=vercel-direct requires verified direct Vercel ingress.

All consumers of the configured project/model must participate in the same reservation scope or be disabled. Cross-model shared quotas require coordinated allocation before activation. Credential containment and verified current usage remain owner checkpoints.

## Explicit ledger reconciliation

No public or startup endpoint initializes quota. The projectQuotaKeys helper derives four scoped Redis keys using the existing admission HMAC and fresh namespace. An operator with approved access must establish the reconciliation key and counters from verified usage.

The reconciliation JSON has epoch, projectId, model, validUntil, dayStart, dayEnd and expected fields. expected contains the three counter expiry timestamps. A zero value permits an initially absent counter only for a confirmed unused baseline. Nonzero usage requires the corresponding accepted admission counter representation and its expiry. The day values use the existing Pacific-day helper. validUntil must expire by the reviewed baseline’s validity bound, normally no later than dayEnd.

Changing epoch, losing a counter, passing midnight or reaching validUntil causes rejection until reconciliation. Application requests do not refill or recreate unknown quota. Reserving a request with an uncertain response retains its debit. The accepted orchestration reserves each assessment, retry and guidance dispatch separately. A denied guidance reservation rejects the turn instead of silently substituting mock responses.

## Minimum owner activation steps

1. Contain the previously exposed credential under separate approval and confirm control of every project consumer.
2. Verify current free-tier model access, limits, current usage and reporting lag. Approve the lower application allocation and baseline.
3. Supply validated existing target configuration, restricted credentials, matching exercise/key rings and verified direct ingress.
4. Reconcile the Redis ledger explicitly. The TASK18B2 synthetic hosted check passed. Establish real reconciliation only after containment and usage evidence are accepted.
5. Authorize a bounded live acceptance run. Only after it passes, approve installing/enabling the server gate and publishing. Until then Mock Demo remains the working public release.

## Voice and tests

Live narration uses installed local English voices, with normalization, playback controls and reset cleanup. Device quality varies and long replies remain subject to the existing 60-second playback watchdog. Bundled Kokoro quality applies to the fixed Mock Demo script. Dynamic neural TTS would require separate work.

Focused checks passed lint, strict typecheck, production build and 94 unit cases for configuration, admission, dispatch, API/client contracts and narration. Browser checks verified default-disabled mode and a synthetic live hint/reset using mocked browser speech. No provider network request was made.

For the Lua check, use an isolated Python environment with fakeredis[lua]==2.34.1 and redis==6.4.0, then run python work/project-quota-lua.py. This executes the actual Lua with a local emulator. It supplements the previously accepted native Redis evidence and is complemented by the narrow hosted acceptance documented in HOSTED-VERIFICATION.md.

## TASK18B4 owner acceptance runner

The local launcher `work/owner-acceptance.mjs` binds only to 127.0.0.1:3304, checks the socket peer and Host/Origin, discards caller-supplied internal headers and stamps an ephemeral server-only proof. The API verifies that proof and rejects this adapter on Vercel. The runner is intended for the owner's trusted local machine (other processes on that machine are within its trust boundary). It never creates a quota or acceptance record.

Each start reserves one slot, including reset. Successful starts register their resulting session ID before returning it. Only registered sessions can reserve a new submission. Unique submission IDs are scoped to the session and counted after repository capability/replay validation; exact replays and retries of the same logical request do not consume another submission slot. Every assessment, provider retry and generated guidance reserves a dispatch and conservative input estimate. Reservation failures, including uncertain responses, block generation. Charges are retained even if a downstream check or provider fails. The single Redis record atomically enforces 3 starts, 9 unique submissions, 12 dispatches, 100,000 estimated input tokens, and rolling 6 RPM/50,000 input TPM. Existing project quota checks remain mandatory and can deny earlier. The run may end before all nine submissions complete.

Before running, separately authorize credential containment, authoritative usage reconciliation, private credential installation, verified quota/allocation/epoch configuration and real ledger initialization as described above. Set the existing `THINKSTEP_FRESH_QUOTA_CONFIRMED=1` only after successful reconciliation. Maintain the existing project ceilings (12 RPM/200,000 input TPM/400 RPD or lower). Use one unique epoch for the entire acceptance run. Provision the acceptance key using `acceptanceKey(secret, freshRedisPrefix, projectId, model, epoch)` in `lib/server/admission/acceptance.ts` (the secret is the existing admission HMAC). Explicitly initialize once, with TTL ending at `expiresAt`, and only under separately authorized owner control. The record format is:

```json
{"epoch":"<same approved quota epoch>","projectId":"<verified project>","model":"<verified model>","armedAt":0,"expiresAt":0,"starts":0,"sessions":[],"submissions":[],"dispatches":[]}
```

Replace both timestamp placeholders with actual epoch milliseconds. Set `armedAt` to the explicit arming time and `expiresAt` to the earlier of arming time plus 3,600,000 ms or the next Pacific midnight. Do not overwrite an existing record or rearm an expired/lost run. The atomic script checks Redis time, scope, expiry, Pacific-day bounds and stored counters; it requires GET/PSETEX/TIME only. An expired or missing record denies admission. Reset, restart and retries retain the same epoch and budget. No new infrastructure or ACL expansion is required.

After prerequisites are met, from the publication worktree using Node 24:

```sh
npm ci
THINKSTEP_LIVE_ENABLED=0 THINKSTEP_FRESH_QUOTA_CONFIRMED=0 npm run build
THINKSTEP_OWNER_ACCEPTANCE=1 node work/owner-acceptance.mjs
```

Open http://127.0.0.1:3304/live. Stop the runner after the bounded run. The launcher supplies the temporary owner-loopback ingress and runtime live flag. Neither the build nor the launcher initializes a ledger. Do not export the launcher proof or use this adapter in a hosted deployment.

Focused verification: 54 Vitest cases, actual isolated Lua concurrency/exhaustion/restart/expiry checks, strict TypeScript, scoped lint, production build and production owner-runner smoke (with quota confirmation forced off). The smoke covers the trusted loopback origin even when Next reconstructs localhost, invalid Host and cross-origin rejection. It makes no Gemini or Redis calls.
