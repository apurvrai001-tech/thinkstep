# ThinkStep v1.1.1

Accepted Heart voice for dynamic narration through lazy on-device Kokoro Q8/WASM. Preserves original speed/pitch, prerecorded onboarding, initial playback, mute/reset/exit cancellation, typing fallback and whiteboard scope. Default Mock Demo uses bundled recordings without model downloads.

Scoped client GPL-3.0-only and MIT build-support grants were expressly approved by the owner, including supplied-code/content rights. Root LICENSE and CLIENT-LICENSE-SCOPE.txt define the exact grant; upstream terms remain. User-visible notices link both engine and client corresponding source. Engine data and the 12.50-second synthetic narration sample match previously accepted bytes. Source archive builds in the credential-free fixture environment.

Prior accepted voice/unit/failure/mobile-context evidence is reused. Release checks cover source-archive build, production build/TypeScript, scoped lint, secret exclusion and CI. Physical-phone resource/autoplay remain unverified. Model assets total about93MB plus runtime files; preparation and synthesis depend on device/network. Devices reporting at most2GB decline model allocation; unknown-memory touch devices require explicit activation. Both workers terminate on cancellation. Engine WASM capped64MiB.

Public Live Tutor and quota confirmation are disabled pending separate project-wide reconciliation. Last production authority expired2026-12-21 08:00UTC. Available CLI returns redacted receipt/authority material; missing usage is never zero. Owner action: provide an authorized unredacted read path plus current all-consumer usage/reporting-lag upper bound, or a verified quiet interval across a Pacific-day reset, then reconcile and atomically renew without lowering existing counters. Historical179/closed records are preserved. Existing Neon retention and GitHub retention0 remain; no provider generation in this release.

Existing public URL and v1.0.1/v1.1.0 rollback references are retained. Rollback never restores credentials or quota counters.

Linux installation uses the upstream ONNX installer's documented CUDA-download skip flag in .npmrc. The optional GPU artifact download failed in the original release attempt; browser WASM assets and CPU package remain available.
