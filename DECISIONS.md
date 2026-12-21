# Release decisions

## v1.1.1 owner-approved grant applied

Apply only the exact scoped GPL-3.0-only client and MIT build-support grants approved by owner with confirmed title to supplied code/content. Publish full corresponding source and notices beside client/engine code. Preserve upstream and separate asset terms. Ship voice release with production live/quota-confirmation0 while reconciliation is unresolved; no counter resets or provider checks.

## TASK20F minimum conservative licensing scope

Propose GPL-3.0-only for original browser client and exact MIT permission for build/fixture support, with third-party notices retained. This avoids depending on unresolved engine-only aggregation status. Scope/notice and obligations are prepared in docs/VOICE-LICENSE-PROPOSAL.md for explicit approval. Supplied Nomi/code/content ownership needs owner confirmation despite single-account Git authorship. Prior quiet/reset reconciliation cannot be carried forward after public activation; redacted production receipt is not usage evidence.

## TASK20E conditional approval does not resolve combined-work scope

Apply the owner's explicit STOP condition. Approval for GPL engine distribution is conditional on compatibility and does not grant a GPL license for ThinkStep client code. Existing separate-worker architecture alone does not establish compatibility. Hold v1.1.1 pending qualified assessment of the actual program boundary or explicit owner approval of compatible licensing for the affected owned client scope. Retain accepted runtime evidence.

## TASK20D independently sourced phoneme engine

Replace the opaque binary with pinned eSpeak NG source/patch build. Exact pronunciation data and sampled waveform equality preserve the accepted Heart voice. Independent workers exchange text/IPA and are both owned by the cancellation controller; engine WASM capped at 64 MiB. Provide corresponding source and notices beside object code. GPL applies to engine, Apache terms to adapted upstream normalization, and owner approval of distribution scope remains necessary because worker separation alone cannot settle combined-work applicability.

## TASK20C resource limits and distribution gate

Keep the owner-accepted Heart preset and local architecture. Devices reporting at most 2 GB cannot load weights, and unknown-memory touch devices require an explicit model activation. Release model memory on explicit cancellation even when idle; retain cached assets and keep normal onboarding handoff and playback completion warm. Failed preparation requires deliberate retry. Do not publish the candidate until complete corresponding source and applicable distribution terms for the embedded eSpeak NG engine are established. No project-wide license decision was made.

## TASK20B local neural narration

Use one lazy pinned Kokoro Q8/WASM worker and the existing unlocked media element; retain accepted clips for onboarding/initial question in both modes. Cache model assets only, keep generated audio/text in memory, bound lookahead to one sentence, and terminate loading/busy workers on reset/mute/exit while retaining an idle ready model. Warmup survives normal greeting completion, handoff and reasoning submission. Default Mock Demo does not download the model; explicit production live default is local Heart with no silent device-voice fallback. Devices reporting<=2GB decline model loading; other mobile hardware remains subject to acceptance. Accept measured CPU latency/large memory as explicit local limitations, not a production parity claim. No backend TTS or hosted expansion. Embedded phonemizer engine distribution/license review precedes any future publication.

## TASK20A unified voice proposal, not implementation

Prefer client-only Kokoro worker for dynamic authorized narration, preserving accepted Heart clips and current controller lifecycle. Reproduce renderer speed/pitch processing, not just voice name. Q8/WASM is a candidate requiring audible parity and mobile measurements; FP32 is the fidelity reference and optional WebGPU path. Keep typing available and never silently change voices on failure. No backend TTS or infrastructure expansion proposed. See docs/UNIFIED-VOICE.md for cache/privacy/size limits and approval-stage implementation plan.

## TASK19F-PRODUCTION-RETENTION

Use explicit production execution mode with60-second invocation limit; keep bounded diagnostic mode as default, with mandatory absolute expiry. Reject mixed production/expiry settings. Evaluate Function Free suitability through documented workload estimates because official Console summaries omit Function counters; never equate estimates with actual billing. Retain fail-closed live health and no paid expansion, accepting limited portfolio capacity rather than promising sustained outage/load availability.

## TASK19F-NEON-INGRESS — retain native admission checks

The09:48 scheduled delivery failed a combined ingress predicate, with no record identifying the individual condition. Keep method, configured path, exact host and Neon-stripped trusted trigger header checks unchanged. Emit fixed per-predicate rejection markers locally; do not relax authentication or infer a platform mismatch without a genuine delivery containing the new diagnostics. Keep all execution gates disabled pending separate approval.

The v1.0.0 portfolio uses the owner-accepted local demo with fixed Kokoro Heart narration and bounded rule-based assessment. The existing server policy controls hint budgets and solution disclosure. The audio route serves only the capability-authorized current reply.

The owner accepted the voice and reset behavior by listening. Retain the installed-voice picker for device preferences. Preserve the original competition repository and deployment by publishing to a separate thinkstep-portfolio repository.

Document upstream model and renderer licenses and generated-audio provenance. A project-wide reuse license requires the owner’s selection. This release makes no new source, artwork or generated-audio licensing grant.

## TASK18A independent workspace scrolling

Give desktop shell and grid rows a viewport-bounded height, with shrinkable children. Keep headers, portrait, board toolbar, narration controls and composer outside the conversation history scroller. Reserve narration control height so speaking and replay states preserve board geometry.

Follow history while within 80 pixels of its bottom. An upward scroll beyond that distance pauses following. Reset restores following. Observe both content and container resizing, then clean up observers and visual viewport listeners on exit. Mobile drawer height and bottom inset follow the visual viewport for keyboard resizing.

## TASK18A physical-phone UUID compatibility

Generate browser submission and stroke identifiers with crypto.getRandomValues and standard UUID v4 version and variant bits. This keeps identifiers cryptographically random on the HTTP LAN origin used for phone acceptance, where crypto.randomUUID is unavailable. Reuse this implementation in the tutoring client and whiteboard and include it in the isolated demo launcher.

## TASK18B1 local integration

Keep the fresh-staging safety flag and introduce a separate disabled-by-default live gate. Read service pins and project/model scope from validated server configuration. Reuse the existing atomic Redis counters with a reconciliation guard, requiring an owner-initialized ledger and expiring verification. Require explicit reconciliation on day rollover or lost state rather than inferring unused quota. Use browser-native speech for dynamic live replies and bundled clips only for Mock Demo.

## TASK18B2 hosted compatibility

Retain the existing restricted Redis ACL. Use GET to detect absent counters and PSETEX for reconciliation metadata until validUntil. Copy KEYS before selecting counter keys because hosted Upstash treats the provided table as read-only. Hosted tests stay inside unique synthetic fixture keys within the approved prefix and expire their keys after verification. Real quota initialization remains gated on owner-provided containment and usage evidence.

## 2026-12-18 — quota observations do not initialize a live balance

The owner-authorized read-only AI Studio recheck confirms current Nomi/Free model limits, but the refreshed one-day usage view reports missing data. Treat displayed zero totals and period peaks as insufficient for ledger initialization. Keep live mode and confirmation disabled until authoritative current-day usage, reporting lag, consumer containment and an approved allocation/baseline are established. No real quota receipt or ledger was created.

## TASK18B3 — proposed owner-only acceptance, awaiting approval

Prefer a short-lived single-run loopback runner and existing Redis/PostgreSQL/orchestration over hosted activation or new infrastructure. Require cumulative caps in addition to rolling/project quotas, and derive local client identity from the actual socket instead of pretending localhost is Vercel. Missing current-day metrics and an exposed key with no application restriction remain blockers; metadata cannot establish all key holders. This is a design proposal only, with no acceptance state or credential changes.

## TASK18B4 — bounded local acceptance implementation

Use one explicitly armed record keyed by existing project/model/epoch and admission HMAC, with atomic persistent session, submission, dispatch and token reservations and Redis-time expiry. Separate acceptance and existing project reservations are conservative: neither uncertain nor downstream-denied reservations are refunded. The loopback custom server stamps a freshly generated internal proof after checking its real socket peer and request origin/host. The existing direct Vercel adapter is unchanged. The owner must authorize arming separately after containment and usage reconciliation.

## TASK18B5 — replacement verified, reconciliation still required

Owner's rotation resolves the prior active exposed-key inventory at control-plane level. Keep the replacement private to the owner runner and preserve production configuration during local acceptance. Empty current-day Monitoring series and absent Redis counters are insufficient to initialize zero. Require supported baseline and explicit atomic initialization with no overwrite, then separate owner approval for bounded generation. Preserve the previous encrypted backups and new recovery envelope outside Git.

## TASK18B6 — conservative acceptance baseline proposal

Use the positive 28-day quota and all-key request observations with a conservative lag allowance, rather than an empty-day interpretation. Proposed daily debit 160 retains all 61 reported requests plus 90 lag/boundary units and rounding. Saturate the project minute counters at initialization, wait through their expiry, and retain the 12-dispatch/100,000-token cumulative and 6 RPM/50,000 TPM acceptance limits. The prepared Lua rejects existing state and is tested locally only. Real initialization and generation remain separate owner approvals.

## TASK18C resume — expired-run renewal proposal

The first real run stopped on Gemini's off_topic classification of explicit in-scope confusion. The daily reservations persisted after the original reconciliation/acceptance expiry. A renewal must preserve both the 163 project debit and 3 app debit, plus all prior cumulative acceptance charges. Since the expired session IDs and original per-dispatch charge split are unrecoverable, the proposed renewal uses explicit accounting placeholders and conservative current timestamps with exact aggregate counts and tokens. These are not additional provider calls. Require a separately approved new epoch, same day, new common expiry and no existing-state overwrite. Do not renew before owner approval. The confusion classification failure remains an open learning-quality defect.

## TASK18C-FIX — contextual assessment and single bounded renewal

Explicit exercise-related confusion and conceptual questions are assessment inputs, even without a numeric trace. The v5 prompt teaches that boundary with examples and previous-gap context. A conservative complete-utterance safeguard only recovers clearly in-scope help from off_topic/ambiguous outcomes; deterministic tutoring policy and disclosure limits are unchanged. The live provider itself classified the previous failed confusion correctly after the prompt revision. The guidance service returned 503, so the one approved renewal stopped with all debits retained.

## TASK18C-RECOVERY — retain failed dispatch charges

Treat the two guidance 503 responses as transient upstream failures. Existing failure persistence/lease release and deterministic counters behaved correctly, so application behavior was left unchanged. The final approved continuation used the remaining session slot and stopped at the second upstream 503. Preserve all eleven dispatch charges; the remaining one dispatch cannot support an assessment-plus-guidance retry. Do not silently add a session, extend expiry or replenish reservations.

## TASK18F1 — policy-authorized deterministic guidance on upstream 503

A validated assessment and deterministic transition already establish the permitted hint or summary. When the admitted guidance call returns a confirmed upstream 503, reuse the existing labelled deterministic guidance and persist it through the unchanged lease-fenced repository path. Keep the failed dispatch charged and make no further provider attempt. Do not substitute for admission denial, uncertain quota, lease fencing, missing assessment or other admitted provider failures. Close the current acceptance with all consumed usage retained; future live verification remains unperformed.

## TASK18E1 — bounded structured server health events

Reuse existing console output with a versioned strict schema of low-cardinality enums, HTTP statuses and bounded millisecond durations. Keep the previous optional diagnostic contract intact. Measure assessment including validation/retry and provider dispatches separately so a recovered 503 remains visible. Count fallback only after persistence and replay separately; logging is best effort and cannot alter decisions. Reuse log-viewer timestamps and free jq aggregation, with no identifiers, payloads, new monitoring service or alert infrastructure.

## TASK18E2 — reuse bounded retention function with attended execution

Existing expiry, lease recovery and restricted cascade purge meet the reviewed behavior without schema changes. Prepare one 100-parent transaction per short-lived client invocation, at most five batches per owner window. For attended local live tests, owner-triggered windows can follow the existing cadence and final drain. They do not establish an unattended purge guarantee. Keep database backup/recovery and key-retirement policy separate, and require explicit approval for hosted deletions and any future unattended timing. No scheduler or continuously running connection is introduced.

## TASK18E3 — retain verified envelope and separate manual transfer

The current existing encrypted backup is byte-exact and contains all credential/key-ring/configuration material presently configured. Reuse it unchanged and retain earlier envelopes and the existing recovery key. Prepare only a local ciphertext/verifier/manifest package; the owner transfers it and the existing binary recovery key to independently protected off-device destinations. Off-device completion requires retrieved-copy verification and owner confirmation. No automatic cloud upload or new key generation.

## TASK18G — freeze and targeted acceptance approval plan

Freeze features. Use two fresh sessions and four submissions for the remaining learning/reset sequence, with six nominal provider reservations; reuse already passed synthetic 503 evidence unless a natural 503 exercises the latest labelled fallback. Record live fallback as unobserved if none occurs. Exact byte estimates from captured synthetic request objects support planning, not a guaranteed tokenizer or model-output bound. Require a separate new allocation because the prior acceptance is closed, preserve daily consumption, and distinguish operator sequence limits from existing immutable software caps. No allocation or executable feature change in this task.

## TASK18G1 — separate final allocation and stop boundary

Preserve the prior closed epoch and same-day daily 171, archive the old reconciliation and fund one separate acceptance identity. Enforce the approved lower caps in the one-off owner build only, restoring frozen source. After successful hints and authorized solution API response, stop on terminal locator ambiguity rather than replaying generation; retain all four dispatch charges. Close the new run and document incomplete replay/reset/correct/UI verification. No product feature change.

## TASK18G2 — scope terminal locator and retain live evidence distinction

Use a scoped tutor-message locator because terminal summary explanation can also render in the summary card. Complete terminal rendering/replay/reset verification with current components and authorized existing fixtures, with explicit browser fixture shaping and canonical server replay comparisons. Retain genuine live hints and solution API results separately. Correct model recognition still requires one separately approved live trace; propose 1 session/1 submission/3 dispatches/30,000 estimated tokens without reopening closed budgets.

## TASK18G3 resume — do not infer successful correct recognition or refill expired budget

A schema-valid assessment response followed by guidance 504 provides no completed correct summary evidence. On resume both session and acceptance expiry had elapsed; preserve 177 daily debit and recovered consumption 1/1/2/12,563. One remaining dispatch and zero new session slots cannot fund a fresh assessment-plus-guidance attempt. Any continuation needs explicit revised session/submission/dispatch ceilings, while keeping the remaining 17,437 token headroom and all earlier reservations. No automatic renewal or 504 fallback change.

## TASK18F2 — confirmed upstream guidance 504 uses authorized fallback

Apply the established 503 deterministic recovery to confirmed upstream guidance 504 only, after a validated assessment and deterministic policy transition. Preserve existing evidence-based summary/trace extension, persistence/lease checks and charged failed dispatch. Distinguish 504 in the existing allowlisted operational events. Local deadlines and unknown admission/provider errors remain fail-closed. This offline correction does not turn the prior failed live attempt into a passed result and creates no new allocation.

## TASK18G3-FINAL — close on session-admission failure

Use a separate atomically bounded 1/1/2/17,437 allowance without lowering same-day 177/17 daily cells or reopening historical records. Session-start admission failed before generation. Retain the charged start, close the authority immediately, and do not reuse unused submissions/dispatches/tokens without separate approval. Successful fail-closed behavior does not establish the underlying Redis/admission failure cause or a passed learner acceptance. No feature or timeout change.

## TASK18G4 — preserve ambiguous committed admission and avoid speculative correction

Treat committed ordinary start state plus unavailable acknowledgement as an uncertain admission outcome: keep both reservations and the closed allocation. Do not infer an ACL/epoch/provider failure or repair by raising Redis deadlines, retrying state-changing EVAL, refunding the start or reopening budgets. Current read-only checks succeed and no runtime defect is reproduced. Retain a targeted lost-acknowledgement regression; acknowledge that historical timeout versus transport/response cause is not recoverable from discarded exceptions. Any future diagnostic instrumentation must emit categories only, never raw SDK errors/commands.

## TASK18G5 — observe individual admission acknowledgements without changing decisions

Reuse the strict schema-1 health stream with an admission_error event containing stage, reason and durationMs only. Inspect allowlisted exception names/codes and bounded causes without reading messages. Keep unknown/authority refusal distinct from a proven timeout; invalid shape/JSON is malformed acknowledgement. Reuse each gate's existing schema and mapping; do not add retries, refunds, deadline changes or budget initialization. Instrument ordinary, acceptance and project quota Redis boundaries so a future failure identifies the gate without private correlation identifiers. No retrospective attribution or new live authority.

## TASK18G6 — retain genuine terminal evidence and separate qualitative recommendation review

Fund exactly one separate1/1/2/17,437 owner allowance after same-day reconciliation, archive rather than discard previous closed authority, and close immediately after the sole attempt. Both genuine stages succeeded; retain daily177 historical baseline and179 current debit with all prior allocations. Automated terminal acceptance proves model recognition and policy completion, while a generic duplicate-value next step provides only partial personalization/Concept-Card grounding evidence. Report that limitation without modifying the frozen feature or spending another dispatch. No authority reuse/refund or public activation.

## TASK19A — close functional testing and gate activation on operations

Owner accepts core live functional evidence and defers partial recommendation personalization without more generation or feature work. Make docs/PRODUCTION-READINESS.md the current handoff, superseding historical requests to repeat containment/acceptance. Require retention/recovery, production configuration/quota ownership, hosted log visibility and explicit publication/live authorization. Use existing resources with attended windows as the minimal operating option; unattended intake requires approved coverage of the existing retention target. Roll out gate-off source first, preserve Mock Demo/public alias and exact ready rollback deployment, then separately activate valid production authority. A source bundle excludes uncommitted integration, and restoring code/database must never reset Redis usage or reopen closed allocations.

## TASK19B1 — native retention proof and missing login checkpoint

Complete native SKIP LOCKED/concurrent batch proof using existing cached PostgreSQL17.12 and actual schema in a removed disposable local fixture. Reuse the existing restricted retention group and purge function; hosted metadata proves its LOGIN identity is absent, so require separate approval for that identity/password rather than using admin/runtime or silently changing the group. Prepare a read-only connection privilege preflight and private psql service workflow. Continue attended cleanup every5minutes through the30-minute post-intake tail; a delayed final-only cleanup would violate earlier rows'15-minute lag target. Zero may mean locks were skipped. Monitoring uses separate existing read-only owner access, not expanded retention privileges.

## TASK19B2 — separate retention identity and retention-inclusive encrypted recovery

Create only the owner-approved restricted LOGIN and sole existing retention-group membership. Keep its credentials outside runtime/Vercel and its privilege verification read-only. Neon rejects client-prehashed passwords; reuse the accepted bound-parameter temporary SECURITY INVOKER provisioning path with verified existing logging safeguards, not an administrator API role or password-bearing SQL history. No persistent helper remains. Reuse the existing encryption key/AES-GCM with fresh nonce; extend authenticated payload2/recovery utility to include fixed operator-only files, preserve old envelopes and reject old-tool silent omissions. Provisioning/preflight success authorizes neither purge nor unattended coverage. Full SQL-statistics-content inspection remains unavailable without its absent extension; do not install one under this task.

## TASK19B3 — proposed automated retention and fail-closed coverage

Owner rejects recurring operator cleanup. Recommend existing public GitHub Actions as the primary five-minute scheduler, restricted retention login and existing purge function, with Redis-only idle ticks/heartbeat to preserve Neon free compute. Establish bounded pre-start activity marker, fenced worker lease and version-safe empty-state proof via a proposed minimal aggregate-only read function. Stop live admission on unhealthy coverage; automatically resume after verified cleanup only while independent quota/config gates remain valid. Document GitHub scheduling delays, drops and inactivity disablement. Neon Function Triggers remain a potential alternative with separately approved deployed resources and restricted credentials. No free strict scheduling/physical-deletion guarantee. Design pending implementation approval, no automated job or hosted mutation performed.

## TASK19B4 — local automated-retention implementation

Owner approved the GitHub Actions design. Implement a disabled-by-default five-minute workflow, five 100-parent batches within a 60-second worker deadline, candidate aggregate-only status function, atomic start revision and fenced worker lease, and a ten-minute live admission health gate. Separate the heartbeat into a worker-owned Redis key outside the existing app ACL prefix, with a new exact-key GET-only app identity, so app code cannot stamp worker health. This refines the original two-key proposal without a new database or project. Missing state waits one full minute before reconciliation and remains gate-off; a locked-only zero or full backlog cannot acknowledge health. Keep hosted function, ACL, secrets, first deletion, workflow enablement and live gate under later explicit approvals. Historical debit179 and closed allocations remain unchanged.

## TASK19B5 — restricted hosted retention preparation

Owner approved only the additive 003 function and two existing-Upstash ACL identities. Apply the exact reviewed migration through the pinned direct TLS owner connection; keep purge unchanged. Grant aggregate status execution only to the restricted retention group, deny runtime/PUBLIC and base-table reads, and verify with the dedicated login. Create separate worker and GET-only heartbeat reader Redis identities with exact key patterns. The app token must remain excluded from the heartbeat namespace, including read-only Lua. Store new tokens only in private operator files and an authenticated encrypted recovery package; remove the temporary Standard administration token. GitHub secret installation is deferred to owner steps because the CLI is unauthenticated and the connector lacks a secret writer. Neither workflow nor Live Tutor is enabled; first purge and publication remain separate approvals.


TASK19C: Reuse existing independent backup key with distinct AES-GCM context for protected unpublished source, intended Git history and content-only recovery. Exclude learner sessions and quota state; never treat backup restoration as fresh quota. GitHub configuration uses direct stdin and disabled enablement variable; independent off-device custody remains owner-controlled.


TASK19C: GitHub secret CA uses the existing trusted root certificate extracted from the full local bundle because the latter exceeds repository secret size limits. Pinned hostname/certificate verification passed with the extracted PEM; existing full-bundle encrypted recovery remains sufficient to reconstruct it. Keep retention enablement0; uploading secrets does not authorize executing cleanup.


TASK19D: owner accepts deferred independent off-device recovery verification; preserve backup/key bytes. Stage existing restricted credentials as Vercel Production Secrets with gates0, direct Vercel ingress and separate heartbeat reader. Leave quota receipt/allocation/epoch absent until explicit fresh reconciliation. Environment configuration does not authorize deployment, cleanup or provider generation.


TASK19F: Stop activation when current quota baseline/free-tier headroom cannot be established; close bounded worker attempt with retention flag0. Initial reconcile_wait is expected protocol behavior and cannot count as cleanup/heartbeat/schedule acceptance. Keep public live admission blocked and withhold v1.1.0 until mandatory gates pass.


Voice initialization hotfix: dispatch initial narration at successful initial entry using current mute preference; reuse onboarding-activated bundled media element. Do not auto-narrate reset, replenish playback queues or bypass autoplay policy.

TASK19F-NEON-SCHEDULER: deployed only the approved restricted Function and disabled trigger. Keep a separate execution0 gate so provisioning/authentication verification cannot clean up. Explicitly override both injected owner DB URLs and validate the actual runtime. GitHub retention stays0; native activation requires bounded hosted-cleanup approval and genuine schedule/health evidence. Preserve existing Redis protocol and historical quota; no application dependencies or retention-policy changes.

Scheduler replacement recommendation (not implemented): prefer one native Neon Function Trigger in the existing Free Singapore project, preserving the retention core and600-second health gate. Require restricted overrides for both injected owner DB URLs and genuine scheduled acceptance. cron-job.org remains conditional because its30-second limit and documented lack of certificate verification require additional engineering/security approval. See docs/SCHEDULER-REPLACEMENT.md; no resources authorized by this design-only checkpoint.

TASK19F-UNBLOCK: accepted custody and continuous gate-off quiescence across December20 Pacific reset establish the new-day zero-generation baseline, independently of missing metrics; retain historical debit179 unchanged. Published only the approved cron offset at3e8ede4. No genuine schedule event arrived through09:04 UTC; stale heartbeat blocks activation and v1.1.0. Keep worker enabled for automatic recovery, live gates off, and preserve all earlier uncommitted documentation. Do not replace scheduled evidence with manual runs or weaken the600-second health gate.
