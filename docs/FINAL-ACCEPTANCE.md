# Final targeted acceptance preparation

TASK19A owner decision: functional testing is CLOSED. TASK18G6 core live acceptance is accepted; partial recommendation personalization is a known limitation. Historical approval proposals below do not authorize another run. All allocations are closed, last verified daily debit179. Remaining work is the [operational release checklist](PRODUCTION-READINESS.md).

Feature development is frozen. Use the latest local implementation and the existing loopback-only work/owner-acceptance.mjs entry. No generation, allocation, ledger write, infrastructure change or repeated successful test was performed for this plan. Public release HEAD remains f8a066046737cfa78edc230d8d6645e7cd8c400e with unpublished local changes. Build the frozen source before the separately approved run so the latest resilience and health events are included.

## Exact sequence

Use two fresh sessions, four unique submissions, one exact replay and one reset. Preserve request identity, capability and histories privately only for the run's retry/replay lifetime.

| Order | Input/action | Required behavior | Nominal provider reservations |
| --- | --- | --- | --- |
| Session A, submission 1 | “I am still confused about which boundary changes when the target is larger. Can you explain why?” | In-scope assessment; warm first boundary hint, hintsUsed 1, no solution; authorized board note and matching chat/speech scope. | 2 |
| A, submission 2 | “I still do not understand why moving low past the middle is safe. Could you explain it another way?” | A differently worded second hint, hintsUsed 2, no extra hint or disclosure. Verify actual whiteboard writing settles. | 2 |
| A, submission 3 | Activate Show solution, sending submission.kind=show_solution. | Deterministically authorized worked trace and summary; no assessment/guidance generation. | 0 |
| Replay | Repeat that exact authorized request ID, capability, version and body. | Identical persisted projection; no new turn, hint, reservation or provider dispatch. | 0 |
| Reset | Activate Start New Run once, interrupting speech if active. | New session B, empty draft/history/board, initial counters, speech/recognition cancellation. Verify no reuse of the old run. | 0 |
| B, submission 1 | Complete reasoning below. | Completed summary with Demonstrated Understanding before hints; no fabricated worked-solution authorization. Verify board response and reset initial counters beforehand. | 2 |

Correct input:

“Start low = 0, high = 8. Mid = floor((0+8)/2) = 4, value 23; 31 > 23 so low = 5. With low = 5 high = 8, mid = 6, value 38; 31 < 38 so high = 5. With low = 5 high = 5, mid = 5, value 31; target found at index 5. Three middle elements inspected.”

No third session or additional learner submissions are needed. The explicit solution control avoids spending another assessment just to interpret a textual solution request.

## Dispatch and estimated input budget

Calculation captured current assessment/guidance request objects with synthetic return values, without calling providers or replaying a test suite. The existing admission charge is UTF-8 JSON request bytes + 256, rather than tokenizer output.

| Case | Assessment estimate | Guidance estimate | Total |
| --- | ---: | ---: | ---: |
| First hint | 7,543 | 4,476 | 12,019 |
| Second hint | 7,704 | 4,717 | 12,421 |
| Correct trace | 7,690 | 4,859 | 12,549 |
| Total | 22,937 | 14,052 | 36,989 |

These are modeled request shapes with one full-current-input evidence quote and one targeted gap. They are estimates, not a guaranteed minimum or worst-case bound on model outputs. An expanded supported shape with eight evidence quotes/gaps gives 42,708 total. The existing orchestration permits one assessment retry per submitted message for eligible upstream 503/504. Three assessment retries add 22,937, giving nine reservations and 65,645 for the expanded modeled case.

Nominal requirement is six reservations and roughly 37,000 estimated input tokens. Proposed operator stop limits are nine reservations and 75,000 estimated input tokens for this sequence, with runtime preflight on the exact serialized request before each dispatch. Validate actual running charges, leave enough for the remaining two-stage turns, and stop rather than exceeding the approved amount. No guidance retry is added. Keep 6 RPM / 50,000 estimated input TPM, waiting for minute headroom before a complete two-stage turn. Keep expiry within one hour and the current Pacific day/verification bounds.

The existing runner's immutable software caps are 3 sessions / 9 unique submissions / 12 reservations / 100,000 estimated input tokens. Lower 2/4/9/75,000 operator limits are execution-harness checks, not newly implemented Redis caps. Owner approval must acknowledge that distinction. No cap or feature change is proposed for this preparation task. An alternative approval can use the existing hard envelope while requiring the exact two-session sequence and stop conditions above.

## 503 fallback evidence

Reuse the accepted TASK18F1 synthetic 503, persistence, replay and fencing evidence; do not repeat that successful suite merely for this release. The live run uses the same latest guide implementation. If an upstream guidance 503 occurs naturally, require a committed HTTP-200 response with rule_based guidance, fallback true, explicit fallback text/notice and no extra provider dispatch. Confirm provider error 503 followed by committed fallback and successful request events in the existing health stream. Verify unchanged turn/hint/disclosure scope. Never label it generated guidance.

There is no safe way to guarantee a real upstream 503 on demand. If none occurs, record live fallback as not observed and carry forward accepted synthetic fallback evidence. Do not issue extra calls to provoke an error or silently substitute synthetic output into live mode. Owner must accept this evidence arrangement, or separately authorize controlled test-only fault injection through the existing provider dependency boundary before the final run. No injection, new feature or rerun is implemented here.

Admission/quota/lease failure remains fail-closed. Stop on unexpected behavior, provider errors not recovered by the approved 503 fallback, usage uncertainty or any cap. No automatic rerun.

## Allocation and execution approval

The prior acceptance is explicitly closed, retaining 3 sessions, 6 unique submissions, 11 reservations, 65,733 estimated input tokens and project daily debit 171 at last verification. No old allocation remains available for this plan. Approval must fund a separate explicitly identified acceptance envelope; do not reopen the old run or refund its consumption.

At execution time reverify current project/model quota, owner-exclusive credential custody, reporting lag, Pacific day and current Redis daily counts. Reuse same-day counters and TTLs unchanged except normal new reservations. If the last verified daily 171 still holds, nominal six calls reach 177 and nine calls reach 180, beneath internal 400 RPD; fresh evidence can require a higher baseline and is authoritative. Never overwrite existing daily state with these planning numbers. No baseline is stamped by this document.

The initial initializer deliberately refuses existing state. A same-day new approval therefore requires an explicitly reviewed transaction that preserves existing daily counters and archived closed-acceptance evidence while installing only the new acceptance identity/reconciliation. On another Pacific day, follow the existing reset/reconciliation policy with fresh evidence. Preserve previous receipts and consumption history before any TTL expires; TTL expiry itself does not authorize zero usage. Any changed or uncertain state blocks execution.

Approve:
1. The frozen candidate and exact two-session sequence, including recovery of a guidance 503 by the labelled fallback.
2. A separate funded envelope, quota reconciliation, hard-envelope/operator-stop distinction, and one-hour maximum. No automatic retry run.
3. Reuse of accepted synthetic 503 evidence if live 503 is not observed, or explicit controlled fault-injection scope.
4. Owner presence for natural audio/reset confirmation and final stop/results review.

After the authorized transaction and process-only configuration, launch from the approved worktree using Node 24:

```sh
THINKSTEP_OWNER_ACCEPTANCE=1 node work/owner-acceptance.mjs
```

Open http://127.0.0.1:3304/live. Supply validated quota/epoch and confirmation only to that approved process. Stored public live flag remains 0. Capture sanitized timing/status/usage/source data. Preserve capabilities only privately for current exact replay, never in diagnostics. Close the run and stop the server after success/failure. A new build or launcher invocation alone never arms quota.

## Consolidated release checklist

- [ ] Final targeted live acceptance above; owner confirms audio/reset. Existing synthetic policy, touch, scrolling, voice, resilience and observability evidence is reused.
- [ ] Retention connection and dedicated restricted login verified privately, hosted cleanup explicitly approved and attended responsibility assigned. Native fresh lock-contention rerun remains unavailable while Docker is stopped. Unattended cleanup timing needs separate approval; preserve existing policy and backlog bounds. See RETENTION.md.
- [ ] Owner transfers the prepared ciphertext package and existing recovery key to independent off-device destinations and confirms retrieval/integrity/recovery and device-loss access. See RECOVERY.md.
- [ ] Unpublished source is preserved separately from public HEAD, with exact candidate provenance. Credential archive does not contain the changed source. Approve and verify source recovery before publication.
- [ ] Existing database recovery history/retention, content and session restoration exposure, and post-restore expiry purge are understood and accepted. Credential recovery does not back up database/Redis data. Preserve quota accounting across restore; never recreate a fresh budget from restored files.
- [ ] Hosted observability remains pending. After separately approved publication, verify existing log collection for request/stage latency, upstream 503, committed fallback, quota denial and replay with privacy allowlists. No new monitoring subscription is required. See OBSERVABILITY.md.
- [ ] After freeze, prepare final source/file review, targeted changed-file checks/build and credential-safe release scan. Update README/testing/limitations to the final evidence. Do not rerun successful broad audits without a changed risk.
- [ ] Separate owner approval for any GitHub/Vercel publication and public live activation. Preserve working Mock Demo and rollback release. No publication or public activation is authorized by TASK18G.

## TASK18G1 actual result

Partial acceptance, stopped. First and progressive second hints passed with real Gemini, authorized scope and visible board changes. Explicit solution returned HTTP 200 with authorized worked trace and summary, using zero provider calls. The unscoped terminal exact-text locator can match both chat and summary explanation; it stopped the harness before replay, reset, correct reasoning and full solution-board rendering were verified. The full Playwright diagnostic/DOM snapshot was not retained, so this run does not prove an application rendering defect. The private selector is scoped for future review only; no automatic rerun.

Latest source was built successfully after correcting an ignored archived test's .ts filename. That initial preflight issue consumed no session/provider work; the same allocation was preserved. The one-off owner build enforced lower atomic 2/4/9/75,000 caps and restored feature source afterward.

| Measured step | Latency |
| --- | ---: |
| Session start | 3,257 ms |
| First confusion hint | 7,844 ms |
| Progressive second hint | 7,421 ms |
| Explicit solution response | 1,844 ms |

New usage is 1 session, 3 unique submissions, 4 provider dispatches, 24,440 estimated input tokens. Provider-reported usage is 3,667 prompt / 361 output / 4,028 total tokens. No upstream 503 occurred; accepted synthetic fallback evidence is carried forward. Daily debit increased from 171 to 175; all old closed records were preserved and the new run was closed. No allocation remains open for continuation. Outstanding live checks are exact terminal replay, reset and correct reasoning plus terminal whiteboard/UI verification using the corrected locator. Remaining release checklist above still applies.

## TASK18G2 evidence consolidation

The scoped locator and remaining terminal UI checks now pass using existing credential-free fixtures and current components. work/terminal-evidence.mjs starts from the normal Mock Demo learner entry, obtains the policy-authorized terminal fixture, and reproduces the genuine live reply's duplicate-text shape by setting the browser fixture guidance equal to the authorized summary explanation. The fixture server retains its original canonical response for actual exact-replay comparison. This is explicit fixture evidence, not an additional Gemini session or a replay of the closed live session.

The unscoped exact-text locator has two matches; the p[data-message-role=tutor] scoped locator has one and is visible. The rendered solution has the exact three canonical trace rows, final index 5 and three inspected elements. Animated whiteboard finishes and changes pixels. Repeating the exact fixture API request returns the original projection; a new reset session starts with all counters initial, draft/learner history/solution UI cleared and audio objects paused. Replaying the old fixture request after reset remains unchanged. Browser recorded zero external requests and no page errors. A mistaken expected test table cell initially omitted initial high=8; corrected the assertion to explicit per-cell canonical rows, and the focused check passed. Scoped lint and whitespace passed. The isolated Mock Demo server was stopped.

| Acceptance item | Genuine live evidence | Additional fixture evidence / status |
| --- | --- | --- |
| In-scope first confusion hint | PASS TASK18G1, 7,844 ms | Accepted; not repeated live. |
| Progressive second hint | PASS TASK18G1, 7,421 ms | Accepted; not repeated live. |
| Authorized solution | PASS API TASK18G1, 1,844 ms, zero dispatch | Exact table/result and animated board completion PASS TASK18G2 fixture. |
| Exact replay | PASS earlier TASK18C, identical projection with no charges | Terminal fixture replay and old replay after reset PASS. Closed live terminal session was not reopened. |
| Reset | Prior owner/device and synthetic evidence | New session, initial counters, cleared UI/history and paused audio PASS targeted fixture. No new real-provider reset. |
| Guidance 503 fallback | No natural 503 after F1 implementation | Accepted F1 synthetic persistence/fencing/replay evidence retained. |
| Correct reasoning | No verified successful real result found | Remaining targeted live checkpoint. Mock/synthetic correct cases do not establish model recognition. |

Reviewed publication STATE.md and earlier staging Task15A evidence: the earlier genuine correct submission failed upstream at assessment; recent runs stopped before the complete correct trace. There is no documented successful current live assessment/summary for a correct trace. Retain that limitation rather than infer success from simulated outcomes.

### Smallest separately approved correct-reasoning check

Use one new session and one submission containing the exact full trace already specified above. Require real Gemini assessment, policy action summary, Demonstrated Understanding, version/submission count 1, hintsUsed 0 and workedSolutionAuthorized false. A permitted labelled guidance 503 fallback may complete the deterministic summary; report its source explicitly. No hint sequence, reset or additional exercise input is necessary.

Minimum normal path is two provider reservations. Existing measured request shapes estimate 7,690 assessment + 4,859 guidance = 12,549 estimated input tokens, or 14,341 for the previously calculated expanded correct-evidence shape. One existing assessment retry gives up to three reservations and approximately 22,031 in that expanded model. Proposed explicit hard envelope is one session / one submission / three dispatches / 30,000 estimated input tokens, within one hour and applicable Pacific-day/verification bounds. Runtime serialization charges remain authoritative and can stop earlier. Keep 6 RPM/50,000 TPM and existing project limits. No automatic rerun or replenishment.

This check requires separate owner approval and fresh project-wide reconciliation. All previous records remain closed. If same-day daily debit is still 175 at execution, reserve from that debit without lowering it (three possible new requests would reach 178); reverify actual counters/day rather than stamping these planning numbers. On a new Pacific day follow the established reconciliation rules while retaining historical receipts. No allocation was created in TASK18G2.

Remaining release blockers are this correct-reasoning live checkpoint, approved retention connection/execution ownership, independent off-device backup confirmation, unpublished-source and database recovery arrangements, hosted observability verification after separately approved publication, and final release/public-activation authorization. The terminal locator is no longer an open evidence blocker. Physical audible reset was not newly reverified.

## TASK18G3 actual result and renewal boundary

Single correct trace was submitted once. Assessment provider response succeeded, but guidance failed with upstream 504 (11,452 ms), resulting in API 503 at 17,059 ms. The existing approved guidance fallback covers 503 only. Run stopped; no completed terminal summary/label or personalized extension is verified. This run cannot close correct-reasoning acceptance. Successful assessment response used 1,076 prompt/173 output/1,249 total tokens; failed guidance has no returned usage metadata. All reservations retained.

Read-only resume verification confirms version/attempts/hints 0/0/0, failed/unavailable/retryable request and cleared lease. Session expiry 18:32:52.111 UTC. Allocation expiry 19:01:43.796 UTC; its authority records are now absent. No runner remains. Daily counts persist at project 177 / app 17 to the current Pacific midnight, with prior closed records preserved.

Consumed 1 start, 1 unique submission, 2 dispatches and 12,563 estimated tokens. Merely extending the old expiry would leave zero session/submission slots and one dispatch; a fresh two-stage turn is impossible within that remainder. Do not renew a zero-consumed record.

### Concrete minimal revised approval proposal, not executed

If the owner wants one more attempt, explicitly authorize one additional session/submission and two additional dispatches, retaining the remaining 17,437 estimated-input-token headroom rather than refilling tokens. This revises original cumulative ceilings to 2 starts / 2 unique submissions / 4 dispatches / 30,000 estimated tokens; it increases the original dispatch cap by one. No assessment retry can fit the two-dispatch new envelope, so stop at failure/denial. The expected request charge ~12,549 fits nominally, but actual serialized charges may deny before the second call.

Before any approved write, reconcile the current Pacific day, project-wide usage, credential custody and exact daily cells. Same-day existing project 177 and app 17 must remain untouched; new reservations can reach 179/19 if exactly two dispatches occur. Retain G3 recovered receipt 1/1/2/12,563 and all earlier closed records. Archive refreshed scope evidence, require no active overlapping authority, and arm only a separate remaining allowance or an explicit carried-consumption record with matching revised ceilings. Do not use the earlier no-overwrite initializer against existing daily cells, revive the expired lesson, or infer zero from absent authority. New expiry no later than one hour, Pacific midnight and quota verification expiry. Exact private transaction/limited build must match revised approval before execution. No renewal was prepared as executable hosted action or invoked in the resume task.

Owner may instead accept the recorded failure and keep live activation blocked. Any guidance-504 resilience change is a separate feature/fix approval; this task changed no working logic.

## TASK18F2 offline update

Confirmed upstream guidance 504 now follows the existing labelled policy-authorized deterministic fallback, alongside 503. The 59 focused synthetic cases include correct assessment followed by guidance 504, immediate completed summary/Demonstrated Understanding, no hints or unapproved disclosure, validated evidence-based explanation and trace extension, exact replay, concurrent fencing and retained dispatch accounting. Local timeouts and admission/quota uncertainty remain fail-closed. Genuine G3 live terminal acceptance remains unverified; the previous 504 failure is historical evidence, not a retrospective pass. No additional allocation is approved or created.

## TASK18G3-FINAL actual outcome

Fresh reconciliation at 2026-12-18 21:17:41 UTC confirmed the existing Nomi project/model free-tier limits 15 RPM / 250,000 input TPM / 500 RPD. All-key/model 28-day usage showed 78 requests / 52,090 input / 4,050 output tokens; Monitoring aggregate buckets 61 + 17 matched the request total. The previously established conservative 90-request unobserved-traffic allowance gives 168, below the retained same-Pacific-day debit 177. Missing metrics were not interpreted as zero. Existing model daily debit was 17; next Pacific boundary is Dec19 08:00 UTC.

Owner approved one additional session/submission, two dispatches and only the remaining 17,437 estimated tokens. Prepared ignored private runner/initializer under tmp/task18g3-final. Built the existing implementation with temporary one-off atomic ceilings 1/1/2/17,437 and restored product source afterward; production build and TypeScript passed. Kept the existing 6 RPM / 50,000 TPM owner envelope, project authority and disabled stored public gates. No feature change. A single no-overwrite Redis transaction preserved project/model daily cells 177/17 and verified older closed acceptance/archive records unchanged. Allocation initialized at 21:20:23.531 UTC, expiring no later than 22:20:23.531 UTC. Conservatively saturated the first minute and waited for expiry before proceeding.

The one browser attempt reached onboarding, but initial session creation returned HTTP 503 admission_unavailable after 1,893 ms (server request 1,392 ms). Start reservation was charged; no session binding, learner submission or provider dispatch occurred. Persisted counts were starts 1, bound sessions 0, submissions 0, dispatches 0, estimated tokens 0. Project/model daily debit remained 177/17. No Gemini usage or learning-quality/summary evidence was produced; correct-reasoning acceptance remains unresolved. Existing source shows acceptance.start precedes the ordinary per-client start check, so the persisted start alone does not prove successful admission. The precise downstream cause is unverified; no configuration or timeout change was attempted.

Stopped immediately without rerun/replenishment. Atomically closed the acceptance/reconciliation at 21:21:31.155 UTC, read back closure/expiry, retained all reservations and daily cells, and wrote a private final receipt. Local runner/browser shut down; port 3304 has no listener. The allowance is closed, not reusable even though no provider tokens were spent. Source gates remain disabled; no credential, infrastructure, push or deployment changes. Updated STATE.md, DECISIONS.md, SECURITY.md and docs/FINAL-ACCEPTANCE.md. Whitespace verification passed; no repeated broad tests. Remaining blocker: separately authorized diagnosis of session admission failure before another bounded attempt.

## TASK18G4 diagnosis follow-up

Read-only evidence narrows the initial-session failure to a rejected/missing ordinary admission success acknowledgement after its counter committed at 21:21:30.935 UTC. No database session was created in the request window. Current restricted Redis GET/TIME/EVAL and the actual decision Lua with all writes removed pass; ordinary/acceptance writes already prove the required PSETEX permission. Namespace, matching epoch and original validity are consistent; current expiry is deliberate closure. Seven relevant Redis values remained byte-identical across diagnostics, project/model daily 177/17 retained. No allocation or generation.

The original low-level exception/result was discarded by check(), so timeout versus transport/response failure cannot be proven retrospectively. Synthetic post-commit acknowledgement loss reproduces the same fail-closed 503 and retained start, with no SDK retry. All 13 admission tests and scoped ESLint passed. No runtime fix/deadline increase is justified by this evidence. Correct-reasoning acceptance remains outstanding. Before another separately approved allocation, optionally approve enum-only admission error classification to remove this diagnostic gap; never log raw SDK errors containing command/key material.

## TASK18G5 diagnostic readiness

Local admission diagnostics now identify the failing ordinary/acceptance/project gate, timeout/transport/malformed/unexpected category and bounded latency without payloads or secrets. Focused 62 tests, strict TypeScript and scoped lint passed, including actual SDK synthetic post-commit acknowledgement loss with retained charges/no retries. No hosted operation, new allocation or live generation occurred. Original G3-FINAL transport category remains unproven.

Ready to instrument one separately approved bounded attempt after fresh Pacific-day reconciliation and rebuilding the local owner candidate with exact approved caps. Retain historical 177 debit and all closed records; do not reopen/refund the charged start. Existing capture filtering must retain event/stage/reason/durationMs for admission_error as well as other accepted health events. Current generic health-event filter already allows those fields. Follow the existing stop-and-close-on-success/failure sequence; diagnostics do not authorize retries or funding.

## TASK18G6 actual live result

Core correct-reasoning/terminal flow PASS with genuine Gemini assessment and guidance. One approved full trace, session start3,133ms, submit5,207ms; provider assessment1,588ms and guidance1,622ms. Immediate completed summary at version1/submission1, Demonstrated Understanding, zero hints and no solution authorization. Guidance/heading visible and authorized board note written. No retries, fallback, admission errors or browser errors. Synthetic 503/504 evidence remains accepted; no natural failure occurred.

Explanation: "You demonstrated complete Binary Search reasoning before any hint, accurately updating boundaries and finding the target at the correct index." Supported by actual input. Recommendation: "Practice applying binary search on another array with duplicate values." Current validator and automated acceptance pass, but qualitative personalization remains PARTIAL: this is a broad extension, not tied to the learner's specific trace, and duplicate-value practice is not an explicit supplied Concept Card principle. No additional generation or correction was performed under the feature freeze. Do not represent a nonempty nextStep assertion as strong personalized recommendation proof.

Fresh same-Pacific-day reconciliation retained177/17, then exactly two reservations advanced project/model daily to179/19. New allowance used1 start,1 bound session,1 unique submission,2 dispatches and12,549 estimated tokens. Provider actual usage2,084 prompt+283 output=2,367 total tokens. One-hour authority was armed21:40:16.253UTC and explicitly closed21:41:36.037UTC, preserving all charged reservations and byte-exact historical closed records/archive. Unspent4,888 estimated tokens are not reusable. Runner stopped, gates disabled; no push/deployment/public activation.

Remaining acceptance limitation is recommendation personalization/grounding, not model recognition of a complete correct trace. Existing retention, independent backup/recovery, hosted observability and release/public-activation approvals remain unchanged. No rerun or new budget is authorized by this result.
