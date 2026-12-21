# ThinkStep architecture

TASK20D local candidate replaces the embedded phonemizer binary with an independent source-built GPL eSpeak engine. The browser controller owns both dedicated workers, which exchange only text and IPA over MessagePort. Kokoro inference, Heart settings, cache and resource/admission guards are preserved. Source and notices accompany the engine's public static assets. See docs/ATTRIBUTION.md for the remaining distribution decision.

TASK20B local-only voice staging: dynamic authorized guidance uses a lazy Kokoro Q8/WASM worker, with the accepted Heart preset/speed/pitch and fixed recording fast paths. The main controller owns playback/recognition, cancellation and reply-generation fences; the worker owns pinned/hash-verified asset loading, asset-only caching and bounded sentence inference. No TTS backend or new hosted infrastructure. Public deployment remains v1.1.0 with its prior narration until separately approved publication. See docs/UNIFIED-VOICE.md for actual resource measurements and limits.

The Next.js workspace keeps the current session, draft, and pending submission in memory. It sends versioned requests and validates each returned projection before updating the conversation and board. The Concept Card and worked trace stay server-side. The deterministic tutoring policy owns the turn and hint budgets, completion, disclosure, and understanding label. One policy projection scopes chat, speech, and the shared whiteboard.

The standalone localhost demo serves the same workspace with a v2 fixture service. Its scripted assessment feeds the real tutoring policy and its sessions live in process memory. The launcher builds a temporary application from the required UI, policy, fixtures, and assets. Its narration route checks the current server-authorized reply and serves pre-rendered sentence clips. Three public clips cover onboarding and the initial prompt.

The hosted homepage uses the same demo workspace and assessment. Its dedicated API authenticates bounded submission histories with a short-lived receipt, so functions can replay a history across instances and derive the same deterministic reply. Narration is served from the authenticated projection.

The staged v2 source uses opaque session capabilities, a PostgreSQL repository and guarded replay, Redis admission and Gemini assessment and guidance. The portfolio build enables the existing fresh-staging guard and ships empty service pins. The demo needs no configured infrastructure. The PostgreSQL migrations included here document the staged schema and stay outside the demo setup.

## Local live-mode integration

Live Tutor has a dynamic /live route and an entry in Mock Demo onboarding only when THINKSTEP_LIVE_ENABLED is explicitly 1. Production configuration has not been enabled. The existing fresh-staging flag remains forced on by the build. The live composition validates project/model quota scope, approved service pins, exercise identity, restricted database roles, credentials and key rings before constructing the existing orchestration.

connectAdmission now supplies a Redis-backed project quota authority when a verified quota, explicit operator allocation, ledger epoch and credentials are present. The authority extends the accepted atomic counter script with a reconciliation guard in the same EVAL. A missing ledger, expired verification, wrong scope/day/epoch or lost active counter blocks dispatch. Runtime requests never initialize or reconstruct an unknown ledger. Day changes require explicit reconciliation.

Mock Demo keeps its signed-history transport and bundled Kokoro clips. Live Tutor sends only validated guidance to installed browser voices. Its speech path does not request demo audio.

## Guidance resilience

After a validated assessment and policy transition, a confirmed upstream guidance HTTP 503 or 504 uses the existing deterministic guidance for that same transition. The reply retains rule_based guidance source, fallback true and an explicit text prefix; the existing workspace displays the fallback notice. Persistence still validates the projection and requires the same live lease. Exact replay uses the stored projection. Admission/quota failures and lease errors continue to propagate, and a fallback adds no provider dispatch.

## Operational diagnostics

Tutor orchestration emits runtime-allowlisted structured events to the existing server console for stage latency, provider attempts/retries, admission denial, committed fallback and exact replay. The API boundary records operation latency and status for success and failure, including pre-service rejection. Events carry no learner/session/request data or credentials. Best-effort logging cannot change admission, persistence or replay. Admission acknowledgement errors add allowlisted timeout/transport/malformed/unexpected categories with individual gate latency, including acceptance binding and project quota. No counter, exception or reply content is logged; admission decisions and reservation accounting are unchanged. Free inspection and indicator definitions are documented in docs/OBSERVABILITY.md.

## Local automated-retention integration

The approved GitHub Actions worker is disabled until separately configured and enabled. It uses the restricted retention login for five 100-row purge transactions and an aggregate-only status function. Redis stores a fenced start revision, worker lease and cleanup state. A worker-owned heartbeat sits outside the app Redis token's key scope; live admission reads it through a separate GET-only identity and requires a matching fresh state. Starts mark possible work before database creation; fresh submit and every provider dispatch require healthy coverage. A failed or stale heartbeat denies live work while persisted exact replay remains read-only. Mock Demo does not use the worker or heartbeat. See docs/AUTOMATED-RETENTION.md for activation and free-tier limits.
