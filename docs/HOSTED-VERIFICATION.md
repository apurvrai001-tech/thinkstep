# TASK18B2 configuration and hosted quota check

The publication worktree has an ignored mode-0600 .env.local containing reused fresh-staging runtime/policy Neon connections, restricted Redis credentials, admission HMAC, four original key rings, approved service pins and exercise 8. Administrative credentials remain in the original separate owner configuration. Gemini key, real quota record and quota epoch are absent. Live mode and quota confirmation remain 0.

The narrow hosted test found two incompatibilities missed by the local emulator. The restricted Redis user permits GET and PSETEX but excludes EXISTS and SET. Upstash also treats the script KEYS table as read-only. The guard now copies its counter key list, uses GET for existence checks, and persists reconciliation metadata with PSETEX bounded by validUntil. No Redis permissions were changed.

The hosted fixture used a random synthetic project/model, random HMAC and a unique suffix inside the approved staging prefix. Fixture counters received a five-minute TTL cap. No real quota key was read, reset, seeded or changed. Twelve concurrent calls across two clients produced exactly two grants and ten 429 denials. A new worker retained the limit. Missing ledger and lost active-counter cases returned 503. Cleanup expired each of the four synthetic keys and verified that all were absent.

Run this explicit opt-in check with THINKSTEP_HOSTED_QUOTA_FIXTURE=1 and Vitest on work/hosted-quota.test.ts. Its credentials are loaded only from the ignored local configuration. Normal test runs skip hosted access. Focused lint and 24 authority/configuration/dispatch tests also passed.

## Current Gemini evidence and unresolved owner actions

Google’s current model documentation lists gemini-3.5-flash-lite, structured output and a free tier. Model documentation cannot establish this project's access, active limits or remaining quota. Google applies rate limits per project and resets RPD at Pacific midnight. [Model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) · [Rate-limit documentation](https://ai.google.dev/gemini-api/docs/rate-limits)

Rechecked authenticated AI Studio pages on 2026-12-18 at approximately 08:39–08:42 UTC after the owner enabled Chrome Apple Events JavaScript. The selected project was Nomi (gen-lang-client-0123055841), Free tier. The configured Gemini 3.5 Flash Lite row showed current limits of 15 RPM, 250,000 input TPM and 500 RPD. The 28-day row showed peaks of 12 RPM, 10.43K input TPM and 27 RPD; the seven-day row showed zero peaks. Peaks describe the selected historical period, not the remaining allowance.

The project Usage page, with the All API Keys and All Models filters, showed 61 requests, 35,248 input tokens and 2,867 output tokens for 28 Days. The 1 Day view in UTC-8 showed zero totals accompanied by “No data available.” A full refresh of that one-day URL returned the same missing-data state. This does not establish zero current-day usage. No numeric reporting-lag bound or authoritative current Pacific-day counter was established. Observation occurred shortly after Pacific midnight (00:39 PST); the daily allowance must not be inferred from the 28-day totals or peaks.

[Project rate limits](https://aistudio.google.com/rate-limit?timeRange=last-28-days&project=gen-lang-client-0123055841) · [Project usage](https://aistudio.google.com/usage?timeRange=last-1-day&project=gen-lang-client-0123055841)

No API keys page, credential value, provider-generation endpoint or real Redis quota state was accessed by this recheck. No real quota receipt or zero-usage baseline was stamped.

Before bounded activation the owner must do the following.

1. Resolve the current-day missing-data condition through authoritative project usage/Cloud Monitoring evidence, establish reporting lag and account for all callers. Project/model limits and historical peaks are now observed; remaining quota is not verified.
2. Inventory all applications, people and automation holding the exposed Gemini credential, including the existing production setting. Authorize containment or replacement separately and disable uncontrolled consumers. No rotation occurred here.
3. Confirm that every remaining consumer reserves from the shared ledger or has an enforceable allocation, then approve a reconciled baseline and bounded application budget.
4. Authorize installation of an eligible Gemini credential, real quota record and epoch in private local configuration, explicit real-ledger reconciliation and a small live acceptance run. These remain separate from public enablement and deployment.

The local live gate remains disabled until those actions establish readiness. The public v1.0.1 release was untouched.

## Read-only follow-up acceptance

| Scoped item | Verdict | Evidence |
| --- | --- | --- |
| Current project, tier and configured model limits | PASS | Authenticated Nomi rate-limit row, 28-day and seven-day views, 2026-12-18. |
| Historical project-wide usage | PASS | Usage page with All API Keys / All Models, 28-day totals above. |
| Current-day usage and reporting lag | PARTIAL | Refreshed one-day view reports no data; no verified live balance or lag bound. |
| Credential containment | FAIL (existing finding) | Earlier exposure remains unresolved; consumer inventory is incomplete. No rotation authorized or performed. |
| Task boundary | PASS | Read-only quota/usage pages and public documentation only; no generation, activation, real ledger mutation, push or deployment. |
| UI/accessibility change | N/A | Documentation-only update. |

No application tests rerun: this follow-up changed documentation only and reused the accepted synthetic/hosted checks.

## TASK18B3 — remaining bounded-activation blockers (proposal only)

Read-only Cloud Console observation on 2026-12-18, approximately 08:43–08:47 UTC: Monitoring is accessible in Nomi. The metric generativelanguage.googleapis.com/quota/generate_content_free_tier_requests/usage on generativelanguage.googleapis.com/Location returned zero time series for a one-hour window covering the current Pacific day since midnight. The serviceruntime.googleapis.com/api/request_count metric on consumed_api, filtered to generativelanguage.googleapis.com and grouped by credential_id, also returned no current-window series. A 28-day positive control on request_count returned historical series, including the resource ID matching the active key. These observations do not establish a current-day zero baseline.

The service metrics credential filter listed two similarly named Gemini credentials plus anonymous/unspecified categories; this is not an active-key inventory. The Credentials table showed one active Gemini API Key, created December 6, with a bound service account and Gemini API restriction. Its application-restriction radio control was None. Only metadata and restriction controls were read; the key value was neither read nor shown through a tool. A service-account binding and key ID do not enumerate applications/people holding copies, and the exposed-key identity has not been conclusively matched to this resource.

Google's metric descriptor documents up to 150 seconds visibility delay after sampling for the Gemini quota usage metric. The completed-request metric is sampled every 60 seconds with up to 180 seconds additional visibility delay. At least four minutes after in-flight work completes is therefore a minimum reconciliation quiet window for the completed-request comparison, not proof of completeness or a guarantee that an empty chart means zero. Check the actual sample watermark and service health; retain fail-closed behavior on missing/uncertain data.

Sources: [Gemini quota descriptor](https://docs.cloud.google.com/monitoring/api/metrics_gcp_d_h#generativelanguage) · [Service Runtime descriptor](https://docs.cloud.google.com/monitoring/api/metrics_gcp_p_z#serviceruntime) · [Credential-ID usage attribution](https://cloud.google.com/blog/topics/developers-practitioners/api-keys-are-open-secrets).

### Exact owner actions still required

1. Confirm the exposed key's non-secret resource identity privately; inventory production, local applications, automation and human holders. Authorize containment separately: retain the Gemini-only API restriction and restrict the exposed key to the acceptance machine's verified stable public egress address, if suitable, or approve another effective containment method. Pause other consumers. API restriction alone does not prevent external Gemini use. No rotation is required by this proposal; without effective containment, activation stays blocked. A second credential in the same project would not isolate shared quota.
2. Approve a quiet reconciliation window after containment and completion of outstanding calls. Obtain a fresh Cloud Monitoring export from the current Pacific midnight through a sufficiently settled cutoff: sum the configured model's free-tier request-quota DELTAs for the daily limit_name across locations/methods, and compare completed API requests across credential IDs and response codes, including failures/retries. Confirm recent minute request/token usage and the sample watermark. Resolve the current missing-series state with authoritative evidence rather than inferring zero. Approve a conservative current-usage baseline and headroom; no startup reconstruction or counter reset is permitted.
3. Approve a narrow local implementation checkpoint before any live run. Existing code has rolling token limits and daily request limits, but no cumulative acceptance-token/session/submission caps; the live HTTP adapter currently trusts direct Vercel ingress only. Simplest proposal: a single owner-only runner bound to loopback, using the actual socket peer via clientFromTrustedPeer and the existing orchestration, without fabricating Vercel headers/environment. Reuse the existing restricted Redis namespace for one explicit acceptance ID with atomic hard caps of 3 session starts, 9 unique submitted requests, 12 provider dispatch reservations and 100,000 estimated input tokens across the whole run. Reset/restart/retry must not replenish the acceptance budget; exact replays do not count as new unique submissions and every actual retry/guidance dispatch is charged. Do not refund uncertain reservations. Deny before crossing any cap, on missing state or on expiry; no automatic rearming. Expire within 60 minutes and before Pacific midnight, whichever is earlier. The runner may stop before nine submissions complete because dispatch/token caps take precedence.
4. Approve lower acceptance pacing of 6 RPM / 50,000 input TPM, while retaining the existing 12 RPM / 200,000 input TPM / 400 RPD internal ceilings and all lower verified/shared limits. Retain project-wide historical usage in the real ledger; the 12-dispatch acceptance cap is an additional run limit, not a replacement for the project daily counter. After the preceding checkpoints, separately authorize private credential installation, explicit baseline/epoch reconciliation, arming this single run and bounded generation. Keep public live mode disabled. No such action is authorized or performed in TASK18B3.

| Remaining control | Verdict | Evidence / consequence |
| --- | --- | --- |
| Current usage reconciliation | PARTIAL | Direct current-window Monitoring queries have no time series; historical request positive control works. |
| Exposed credential containment | FAIL | Active key has no application restriction; holder inventory/exposed-resource match unresolved. |
| Cumulative acceptance envelope | FAIL (not implemented) | project-quota.ts has minute RPM/input TPM and daily RPD windows only. |
| Owner-only local ingress | FAIL (not implemented) | tutor-api.ts uses clientFromVercel; keys.ts rejects that adapter outside Vercel. |
| Existing service reuse and task boundary | PASS | Read-only Console queries; no new infrastructure, credentials, ledger writes, generation, public activation, push or deployment. |
| UI/accessibility and regression execution | N/A | Documentation-only proposal; no application change or repeated tests. |

## TASK18B5 — replacement credential and readiness, 2026-12-18

The owner reports creating a new Gemini-only key, deleting the exposed key, and installing the new value privately. Cloud Console metadata confirms the Nomi project has one available key created December 18 with Gemini API restriction and a different resource ID from the previously observed active key. The prior resource ID is absent from the active list and the deleted-credentials view lists one Gemini key deleted December 18. The deleted table does not expose the resource ID, so the match relies on the prior active inventory and owner report. No key values were retrieved from the browser. This establishes control-plane deletion evidence; propagation and replacement provider authentication remain untested. [Google deletion propagation](https://docs.cloud.google.com/gemini/platform/models/migrate/migrate-google-ai#delete_unused_api_keys)

The publication .env.local contains an authorization-format Gemini credential meeting the local schema, owned by the owner and mode 0600. Both live and quota-confirmation flags remain 0, and quota receipt, epoch and allocation are absent. Git excludes the file. The exact replacement was absent from the indexed/reachable 416 Git blobs and all tracked working files across the publication, original staging and separate portfolio checkouts. The local staging and separate portfolio dotenv inventories did not contain another nonempty GEMINI_API_KEY. Vercel name-only metadata confirms a Production GEMINI_API_KEY setting still exists; its value and whether it is old or unrelated were not inspected. Published Mock Demo remains the previously accepted release. Confirm the replacement is held only by the local runner and that no human, automation, AI Studio session or other service uses its quota. No Vercel changes.

A new private AES-256-GCM backup is in ~/.local/share/thinkstep-recovery/staging-18B5/credentials.aesgcm.json, with the existing separate recovery key at ~/.config/thinkstep-recovery/staging-C/recovery.key. The backup directory is mode 0700 and backup and key files 0600. Fresh nonce, byte-exact in-memory recovery of the publication runtime file and original separate owner file, authentication-tag corruption rejection, and the independent existing recovery utility all passed. Original owner file matches the prior E backup. Earlier encrypted backups were retained. Off-device recovery is still the owner's responsibility.

At approximately 10:27 UTC (02:27 PST), direct Cloud Monitoring six-hour views covering Pacific midnight showed zero time series for both completed service requests grouped by credential ID and the free-tier request quota delta grouped by model and limit_name. AI Studio's one-day view still reports missing data with displayed zeros. The current-day total and sample watermark cannot be established from these empty series. The restricted Redis GET-only check confirmed the three project counters, project reconciliation record and three existing model-level admission counters absent. Absence confirms initialization is outstanding, not unused provider quota. No real counter or acceptance record was initialized, updated or reset.

### Scoped evidence

| Control | Verdict | Evidence |
| --- | --- | --- |
| Replacement metadata and local credential containment | PASS (metadata/file scope) | One new available Gemini-only key; private 0600 file and exact Git exclusion. |
| Old credential revocation | PARTIAL | Previous active ID absent, one deleted Gemini row on December 18; propagation and provider rejection untested under no-generation restriction. |
| Backup and recovery | PASS | New authenticated encrypted envelope, byte-exact recovery of both files, bad-tag rejection, independent verifier. |
| Consumer inventory | PARTIAL | Local dotenv inventory and production setting name confirmed; owner must confirm exclusive replacement custody and pause other project consumers. |
| Usage reconciliation | PARTIAL | Current six-hour quota and service request metrics have no time series; one-day missing data. |
| Existing Redis state | PASS (read-only check) | Seven relevant keys absent; no writes. |
| Live acceptance initialization | PARTIAL | Exact preparation below; usable baseline and owner approval pending. |
| Task boundary | PASS | No credential values displayed, no generation, real ledger writes, live activation, Vercel changes, push or deployment. |
| UI/accessibility | N/A | Documentation and private backup only. |

### Prepared initialization, awaiting numeric usage evidence and owner authorization

1. Confirm old-key deletion has propagated, all other consumers are stopped and all outstanding work has completed. The production credential name is a known dependency for future hosted live activation; keep it unused during the local acceptance. Confirm only the local runner has the replacement. Wait for the service-request sampling/visibility window (at least four minutes after outstanding work completes), then establish a trustworthy Pacific-day request total or a conservative supported upper bound B. Establish last-minute usage after quiescence and verify the data watermark. If today's missing data cannot be reconciled, use the next Pacific midnight after containment and confirmed continuous quiescence; recheck the new day's usage after reporting settles and retain fail-closed behavior if uncertainty persists.
2. With fresh verified quota metadata and owner-approved B, require 0 <= B <= 388 to leave the entire 12-dispatch envelope under the 400 RPD internal ceiling. If less headroom is proven, reduce or defer the run rather than increase ceilings. Confirm lower shared limits if applicable. Proposed existing project allocation is 12 RPM / 200,000 input TPM / 400 RPD or lower; the acceptance record independently limits the run to 6 RPM / 50,000 input TPM, 12 dispatches and 100,000 estimated input tokens. Use a new explicit epoch only for this approved run. The observed replacement key is already installed; no additional key provisioning is necessary.
3. Prepare keys with the existing projectQuotaKeys and acceptanceKey helpers using the private existing admission HMAC, approved prefix, verified project/model and epoch. Compute Pacific dayStart/dayEnd with pacificWindow. Read Redis TIME for arming time A, set E=min(A+3600000, dayEnd, verifiedAt+86400000). At initialization verify scope, evidence freshness, quiescence, E>A and that all seven existing model/project keys and the new acceptance key are still absent. If any counter or record exists, stop for reconciliation and preserve it. No automatic acceptance record creation or counter overwrite.
4. Under separate owner authorization use a single atomic Redis EVAL with GET/TIME/PSETEX and all relevant keys in the existing hash tag. Recheck absence and time in the same operation; if B>0, write project-rpd as [[dayEnd,B]] with TTL dayEnd-now. For a verified unused baseline B=0 leave it absent. After quiet-window confirmation the minute counters remain absent. Write project reconciliation with {epoch,projectId,model,validUntil:E,dayStart,dayEnd,expected:[0,0,B>0?dayEnd:0]} and TTL E-now. Write acceptance record {epoch,projectId,model,armedAt:A,expiresAt:E,starts:0,sessions:[],submissions:[],dispatches:[]} with TTL E-now. The app's secondary model counters count its own dispatches and start absent; the project authority includes the proven project baseline. Verify exact post-write metadata and TTL-by-record without printing HMAC keys or secrets. A lost acknowledgement requires read-only reconciliation, not a second initialization.
5. Only after verifying initialization, privately configure THINKSTEP_GEMINI_QUOTAS, THINKSTEP_QUOTA_ALLOCATION, THINKSTEP_QUOTA_EPOCH and THINKSTEP_FRESH_QUOTA_CONFIRMED=1. Keep the stored live flag disabled; invoke the existing owner-only launcher only with explicit bounded-generation approval. The command and stop conditions are in LIVE-ACTIVATION.md. Current-day baseline and initialization authorization remain outstanding. No initializer executed or quota receipt created in this task.

## TASK18B6 — conservative reconciliation proposal, 2026-12-18

Owner confirms exclusive custody of the replacement, installed only in the local private dotenv, with no other replacement-key consumers. At 10:33–10:38 UTC the Cloud Console active-key list still contained exactly one available Gemini API restricted key (the replacement resource ID); the old ID was absent. Deletion was already observed before 10:27 UTC in TASK18B5. More than eight minutes have since elapsed, beyond Google's documented usual few-minute propagation period. The six-hour completed-request view covering this interval returned no series across credential IDs. This is control-plane and elapsed-time evidence consistent with revocation propagation; direct rejection of a request using the revoked secret was not tested. Production credential metadata from B5 remains a dormant dependency, and no other active project API key is listed. No credential strings were retrieved.

Positive quota evidence: at 10:37:54 UTC, Metrics Explorer's 28-day view of generativelanguage.googleapis.com/quota/generate_content_free_tier_requests/usage, resource Location, model gemini-3.5-flash-lite and limit_name GenerateRequestsPerDayPerProjectPerModel-FreeTier, used ALIGN_SUM (2,419,200 seconds) and REDUCE_SUM across locations/methods. The aggregate table displayed 45 debits. This filters the daily-limit series to avoid double-counting the separate minute quota series. AI Studio's current 28-day All API Keys / All Models usage shows 61 completed/reported requests, 35,248 input tokens and 2,867 output tokens. Both periods encompass the current Pacific day. The six-hour same-model quota and all-credential request views still have no series; no zero baseline is inferred.

Use **160 reserved daily requests** as the proposed conservative baseline, rather than treating the day as unused. Charge the larger whole-period observed total of 61 (covers previous days and all models/keys), add 90 for six one-minute buckets at the verified 15 RPM ceiling (allowing for the documented one-minute service request sampling, up to 180 seconds visibility delay, and additional boundary margin), then round 151 up to 160. The direct daily quota metric's positive aggregate of 45 corroborates the usage history. This is an intentionally overcharged bound under the documented reporting latency and verified closed consumer inventory, not a measurement of today's exact usage or a guarantee against metric loss. It leaves 240 internal daily reservations under the 400 ceiling, of which the acceptance runner can reserve at most 12. If evidence indicates delayed/broken ingestion beyond this allowance, another consumer, or revocation uncertainty, do not arm. The alternative is the next Pacific reset at 2026-12-19 08:00 UTC / 13:30 IST, maintaining exclusive custody and quiescence through the reset and settled metrics check.

For the initial minute, reserve the full internal 12 RPM and 200,000 TPM in the project ledger and wait for their conservative 60–65 second expiry before starting the runner. This prevents assuming missing recent metrics mean an empty rolling window. The acceptance controls then enforce the lower 6 RPM and 50,000 TPM, plus all cumulative limits. The initialized hour includes the warm-up.

Sources: [quota metric and reporting delay](https://docs.cloud.google.com/monitoring/api/metrics_gcp_d_h#generativelanguage), [completed request sampling and visibility delay](https://docs.cloud.google.com/monitoring/api/metrics_gcp_p_z#serviceruntime), [key deletion propagation](https://docs.cloud.google.com/gemini/platform/models/migrate/migrate-google-ai#delete_unused_api_keys), [quota reset and scope](https://ai.google.dev/gemini-api/docs/rate-limits).

### Exact prepared transaction (supersedes B5 absent-minute proposal for this run)

Review-only script: work/owner-ledger-initialize.lua. No client invocation is included. The synthetic test work/owner-ledger-initialize-test.py exercised concurrent initialization (one grant, seven denials), preceding counter preservation, invalid evidence, 160 daily debit, saturated minute cells, actual acceptance/project guards, warm-up rejection and subsequent debit increment to 161. It made no hosted calls.

Use an approved private epoch matching both the eventual quota configuration and acceptance record. Derive ordered KEYS with projectQuotaKeys(config, secret, freshRedisPrefix), then admissionKey(secret, prefix, kind, projectId, model) for gemini-rpm, gemini-tpm and gemini-rpd, lastly acceptanceKey(secret, prefix, projectId, model, epoch). These are the eight same-slot keys in script order. Use existing fresh-staging restricted Redis and HMAC; never print private key material. Call one EVAL with this script, eight keys, and one JSON argument only after explicit real-ledger authorization.

For today's proposal the exact evidence argument (milliseconds UTC, replace epoch with one newly approved random ID) is:

```json
{"epoch":"<approved-unique-epoch>","projectId":"gen-lang-client-0123055841","model":"gemini-3.5-flash-lite","dayStart":1797580800000,"dayEnd":1797667200000,"verifiedAt":1797583140000,"observedAt":1797590274000,"quietSince":1797589624000,"baselineRpd":160}
```

verifiedAt uses the prior accepted 08:39 UTC quota verification; observedAt is the final 10:37:54 UTC aggregate observation. quietSince conservatively uses 10:27:04 UTC, when the prior deletion was already observed; owner exclusive custody and the settled all-credential view support the containment interval. Recheck if the day, scope, containment or evidence changes; do not carry the receipt into the next Pacific day. The script uses Redis TIME, validates evidence and bounds, rejects any existing target state, writes four project counters/metadata plus the acceptance record, and sets a common acceptance/ledger expiry at the earlier of now+one hour, Pacific midnight or quota-verification expiry. The project daily cell expires at midnight. It returns success and expiry only; uncertain/partial outcomes require read-only reconciliation and no repeat overwrite. Wait until the two reserved minute cells expire (at most 65 seconds), then after separate generation authorization use the existing loopback launcher. Keep the stored live flag disabled and all public paths closed.

| Scoped control | Verdict | Evidence |
| --- | --- | --- |
| Active API-key inventory and exclusive custody | PASS | One replacement in Console; owner confirms sole local custody, old ID absent. |
| Old-key propagation | PARTIAL | Deletion observed over eight minutes earlier, documented typical delay elapsed, current completed metrics empty; no data-plane revoke probe. |
| Current-day baseline | PASS (conservative proposal) | Positive 28-day quota delta aggregate 45, all-key total 61, 90 lag/boundary allowance, rounded to 160; subject to stated telemetry and containment conditions. |
| Initial minute accounting | PASS (synthetic) | Saturate 12 RPM/200,000 TPM for one conservative minute; actual project guard rejects until expiry. |
| Atomic initializer | PASS (synthetic) | Eight-key atomic absence check; one winner, no overwrite, expiry and actual guard compatibility. |
| Real ledger and live generation | N/A | Review-only initializer; no hosted EVAL or activation performed. |

Approval remains required for the real atomic transaction and the bounded live run.

## TASK18C actual bounded run and proposed renewal

The original atomic initialization and local run succeeded for the first scenario and stopped on an unexpected learning-quality failure in the second scenario. Final receipt and verification are recorded in STATE.md. The original epoch expired at 11:46:21.912 UTC on December 18. The 15:51 UTC Redis read confirmed active project RPD 163 and app RPD 3, both expiring 2026-12-19 08:00 UTC; reconciliation and four minute cells absent. Old acceptance record has elapsed; prior epoch inaccessible from expired reconciliation. No remaining server on port 3304. Fresh 28-day all-key usage 64 requests (three more than the original observation), so 64+90=154 remains below 163. Do not lower either daily counter.

### Proposed renewal, requires explicit owner approval

Use work/owner-ledger-renewal.lua with the existing eight-key order, new unique epoch, and private evidence JSON below. Re-check current-day scope, exclusive custody, telemetry and exact daily cells immediately before any approved write. The previous browser session capability is lost. Carry-over placeholders preserve the recovered aggregate counts without reconstructing actual session/submission IDs; conservatively reseed dispatch accounting entries at renewal time to block initial-minute reuse. These values are carried reservations, not additional provider calls. The script leaves existing daily cells and TTLs untouched, refuses collisions or unexpected prior state, adds saturated minute cells and new reconciliation and acceptance records only. After the minute expires, the remaining allowance is two new sessions, seven unique submissions, nine dispatches, and 83,230 estimated input tokens. Existing application/project caps remain enforced. No automatic rearm.

```json
{"epoch":"<new-owner-approved-epoch>","projectId":"gen-lang-client-0123055841","model":"gemini-3.5-flash-lite","dayStart":1797580800000,"dayEnd":1797667200000,"verifiedAt":1797583140000,"observedAt":1797609114000,"quietSince":1797594381912,"previousExpiry":1797594381912,"projectDaily":163,"appDaily":3,"carriedStarts":1,"carriedSubmissions":2,"carriedDispatches":3,"carriedInputTokens":16770}
```

Use prior expiry as conservative quiet boundary; no observed excess requests since the run. Refresh observation if executing later. Do not renew after Pacific day rollover using this receipt. The one-hour renewal is a fresh explicit authorization, with prior usage carried, not a new full run. The exact synthetic renewal test passes preserving both daily cells, no overwrite, and actual guard enforcement of the remaining session/submission/dispatch limits. Before spending the remaining budget, owner should choose whether to authorize a focused clarification/help classification fix for the actual failed confusion case. No repair or renewal performed in this resume turn.

| Scoped check | Verdict | Evidence |
| --- | --- | --- |
| Original atomic initialization and caps | PASS | Hosted read-back; final 163 project daily, 3 app daily; receipt of 1 start, 2 submissions, 3 dispatches, 16,770 estimated input tokens. |
| Gemini assessment and hint | PASS for first input | Real Gemini misconception assessment and guidance; authorized hint (no reveal), board note. |
| Exact replay | PASS | Identical projection, 301 ms, no added charges. |
| Confusion and second progressive hint | FAIL | Real assessment off_topic for explicitly in-scope confusion; redirect from deterministic policy. Stopped as required. |
| Correct, solution, reset | PARTIAL | Not reached on original live run. |
| Renewal preservation | PASS (synthetic only) | Read-only hosted daily counts; actual Lua in isolated emulator retains daily cells and carry-forward counts. |
| Public/live credential boundary | PASS | Local runner stopped; stored live and quota flags remain disabled. |
| Real renewal | N/A | Approval outstanding; no hosted EVAL or generation in resume turn. |

## TASK18C-RECOVERY — actual results

The original retryable unavailable request was persisted correctly, lease released and attempt/hint counters unchanged at one. Its 30-minute session had expired before this continuation. Current project authority was still valid through 2026-12-18 17:16:52.442 UTC, so the owner-approved continuation used the same epoch and final session slot, without any renewal. Current quota limits were reverified unchanged.

Real confusion guidance passed with a warm acknowledgment, one boundary-focused question and authorized board note, in 11,255 ms. The next progressive-hint assessment passed, but its guidance request returned upstream 503 after 8,748 ms. Run stopped. The latest failed request also persisted failed/unavailable/retryable with no lease and unchanged version 1, attempts 1 and hints 1.

Final verified Redis counters are 171 project daily and 11 app daily, with cumulative 3 starts, 6 unique submissions, 11 dispatches and 65,733 estimated input tokens. Remaining allowance is 0 starts, 3 submissions, 1 dispatch, 34,267 tokens until the same expiry. Normal exact retry requires assessment and guidance and cannot safely fit the single remaining dispatch. The harness kept capability transiently in the browser, which closed on stop. No provider usage refund or request replacement is authorized. Authorized solution/correct/reset remain unverified in live mode.

| Control | Verdict | Evidence |
| --- | --- | --- |
| Failure persistence and lease release | PASS | Read-only database rows show unavailable/retryable and null lease fields for both guidance failures. |
| Turn/hint counters | PASS | Each affected session remains version 1, attempt 1, hint 1, one committed attempt. |
| Exact retry | PARTIAL | Supported within session/authority expiry with same capability/body; original session expired and latest capability was not persisted. Only 1 dispatch remains. |
| Real confusion delivery and whiteboard | PASS | Real Gemini assessment/guidance; warm first hint and rendered authorized note. |
| Progressive hint delivery | FAIL (upstream) | Correct assessment followed by Gemini guidance HTTP 503. |
| Solution, correct answer and reset | PARTIAL | Not reached due stop-on-error. |
| Quota preservation and boundary | PASS | Same epoch/expiry, previous 167 preserved then increased to 171 for four reservations. Runner stopped and persisted live gates remain disabled. |

## TASK18F1 — acceptance closed and offline resilience change

The bounded acceptance was explicitly closed at 2026-12-18 17:13:13.413 UTC. Scope records deny work and retain all counts until Pacific midnight. Project daily 171 and app daily 11 were untouched. Current consumed allowance stays 3 sessions, 6 submissions, 11 dispatches and 65,733 estimated tokens. Both stored live/confirmation flags remain disabled.

A confirmed upstream guidance 503 now uses existing policy-authorized deterministic guidance, labelled rule_based and fallback. The failed provider reservation is retained, and fallback makes no extra dispatch. No assessment, policy, repository/lease or quota authority changes. One hundred focused synthetic cases, strict TypeScript, scoped lint and whitespace passed. Actual provider recovery has not been exercised; no new live allocation or generation.
