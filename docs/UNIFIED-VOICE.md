# Unified Nomi voice — local implementation and original assessment

## TASK20D licensing and exact voice parity

Rebuilt GPL eSpeak NG from 0dfd1d77 plus b774a8f using pinned Emscripten 3.1.30. All 333 files and packed data exactly match the old distribution. Independent engine and text-to-IPA MessagePort replace the opaque phonemizer dependency. Retain Kokoro normalization, Heart vector, Q8 model, tokenization and speed/pitch. Original device-memory gate precedes either worker allocation; both terminate on cancellation. Standalone engine WASM 32 MiB initial/64 MiB maximum.

30 raw and 30 normalized IPA comparisons and invalid/corrupt input checks PASS. Four audio chunks (12.50s) joined to exactly the previous WAV SHA256 `6214b6cb74f79fee77c2300eed033d1651b539ae3211ef4b55d8a2489ef280d2`. Cumulative synthesis 21.26s (prior 21.16s), retaining possible playback gaps. Chromium touch-context load22.19s, first sentence3.34s; WebKit14.54s/4.31s; actual generation, keyboard/typing/reset PASS. Six browser faults, ten unit checks, build/typecheck/lint and dependency audit PASS. Initial fixture launch omitted new static assets; corrected copy and reran. Hardware memory/autoplay remains unverified.

[Source/notice review](ATTRIBUTION.md) and [build instructions](../work/voice-engine/README.md) establish the replacement engine's corresponding source. The archive is served beside the engine and available via explicit link. Owner distribution-scope approval remains the release gate.

## TASK20C release candidate

Owner accepted audible quality, latency, responsiveness and playback. The follow-up reduces weight loading buffers, enforces exact asset sizes and bounds metadata to 4 MB. Model preparation is declined at reported memory <=2 GB, and unknown-memory touch devices can enable neural narration explicitly in the voice picker. Failure remains visible, typing remains usable, and retry is deliberate. Stop/mute/reset/exit dispose of the idle model as well as active work. Normal playback completion retains the ready worker. The cache still contains assets only.

Chromium mobile touch (unknown-memory approval) generated the first 1.90-second sentence in 3.23 seconds after 8.95 seconds worker preparation. WebKit mobile touch passed following correction for the coarse-pointer/zero-touch-point combination, with 19.17 seconds worker preparation and 3.38 seconds first synthesis. Neither run measures physical phone RAM or validates physical Safari audio. The previous owner-accepted desktop timings remain the reference. Browser faults and initial narration regressions passed, with ten focused unit checks and final build/typecheck/lint passing. The production audit reported zero vulnerabilities and changed-file secret scan passed.

Candidate version 1.1.1 is prepared locally. Publication is blocked by the unresolved exact corresponding-source and distribution requirements for the embedded eSpeak NG engine. See [distribution review](ATTRIBUTION.md). The public v1.1.0 release remains in place.

## TASK20B implementation (local only)

Implemented Q8/WASM in a lazy application Web Worker. Live Tutor defaults to `kokoro`; Mock Demo retains its instant `bundled` default and offers explicit on-device selection. Public welcome/preview/lesson recordings are unchanged and used in both modes. Only unmatched reply guidance is synthesized; no backend, provider, quota or hosted configuration changed.

`kokoro.worker.ts` pins onnx-community/Kokoro-82M-v1.0-ONNX revision1939ad2a8e416c0acfeecc08a694d14ef25f2231, Q8 SHA256 fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478 and Heart SHA256 d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b. Heart bytes match the af_heart array in the original offline voices.bin exactly. Existing speed0.90/1.05 and linear1.05 pitch resampling are retained, with mono24kHz16-bit WAV output for dynamic audio. Existing MP3 files are untouched.

Preparation begins at voice-enabled Meet Nomi or explicit neural voice selection. Default Mock Demo, muted selection and devices reporting<=2GB deviceMemory avoid model loading. Browsers that do not expose deviceMemory cannot use that safeguard; low-memory physical phones remain a risk. A180-second load deadline and60-second per-sentence synthesis/playback deadlines return an explicit failure, never an implicit device-voice switch. Typed input remains available during model preparation/failure. Submitting reasoning preserves background preparation rather than restarting the download.

The main bridge deduplicates preparation, validates worker messages and keeps at most one generated sentence ahead of playback. Text is split into small chunks; only authorized guidance enters the worker. Preparation progress is visible in onboarding/settings and workspace status. Model/voice/config files are version-cached, with weight hashes verified on network and cache reads. Cache failure remains usable without persistent storage; no learner-derived audio/text is written to disk. Runtime JS/WASM use browser HTTP caching. No whole-model fallback/download of another precision is attempted.

Reset, mute, stop and lesson exit immediately pause the reused unlocked media element, revoke Blob URLs, cancel recognition and reject pending work. Busy/loading workers are terminated and preparation/request timers cleared; stale replies are ignored by worker identity/request IDs and existing lesson generation fences. An idle ready worker is retained for warm replay, and destroyed with the page. Finishing a prerecorded greeting and normal onboarding handoff do not cancel background preparation. Initial narration still plays once, muted initialization stays silent and reset never queues a new initial narration. Whiteboard projection/version and drawing lifecycle remain unchanged; synthesis never blocks board rendering and no word-level sync is claimed.

### Measured results on the development Mac

Measurements use the local credential-free fixture route, not Gemini. These are device/dev-build observations, not performance guarantees.

| Measurement | Result |
| --- | --- |
| Desktop cold preparation |11.52s from Meet Nomi to ready; worker model/session load10.97s. |
| Desktop cached reload |1.94s from Meet Nomi to ready; worker load1.19s; zero model/voice/config network bytes and five cache hits. |
| Cold model assets |92,887,010bytes including model, voice and config; excludes runtime JS/WASM. Build emits~21.6MB uncompressed WASM plus JS; actual transfer depends on compression/cache. |
| First short sentence |3.24–3.49s synthesis for1.90s audio. |
| Complete fixture reply |Four chunks,12.50s audio,21.16s cumulative synthesis (~1.69x audio duration). One-ahead streaming lowers first-audio delay, but cannot prevent gaps when CPU synthesis is slower than playback. |
| Chromium touch context |14.01s worker cold preparation;3.20s first-sentence synthesis; typing,390px keyboard resize and reset passed. |
| WebKit27.2 touch context |18.00s worker cold preparation;3.48s first-sentence synthesis; playback, typing, keyboard resize and reset passed. This is desktop WebKit emulation, not a physical iPhone. |
| Memory |Summed browser process RSS rose from~863MB to1744MB on cold load and1113MB to1899MB on cached reload. Roughly0.8–0.9GB added at the sampled ready point; not isolated model memory, a peak measurement or unique physical RAM (shared pages may be counted repeatedly). No mobile hardware memory measurement. |

Actual voice quality has not been accepted by a human. Q8/phonemizer differences can affect prosody despite identical Heart weights and processing. Owner audible comparison and physical-phone resource/autoplay acceptance remain pending. Slower devices may fail or run substantially slower; typing and accepted prerecorded clips remain available.

### Focused verification

- Nine voice unit checks: normalization/PCM/pitch, lazy/coalesced preparation, idle reuse, low-memory no-download guard, timer/reset cancellation, stale output rejection, timeout failure and bounded sentence lookahead. Existing voice normalization tests included in the nine.
- Real Chromium desktop Q8/WASM cold/cache and dynamic playback/reset passed; generated file sample uses synthetic fixture guidance only. It joins PCM chunks for listening and does not represent the live synthesis gaps.
- Real Chromium/WebKit touch-enabled mobile layouts passed. Initial fixture banner hit-testing and navigation synchronization were corrected; original timeouts retained. Earlier WebKit verification attempts failed; isolated diagnostics generated valid PCM and the final complete touch run passed. Physical Safari remains unverified.
- Four browser fault cases passed: unsupported Worker, reset during load with late readiness, corrupted voice asset rejection before any model download, and neural selection while muted with no worker/model download. Typing stayed available, no installed voice was silently invoked and reset remained silent.
- Existing four desktop/mobile enabled/muted initial-narration cases passed, with actual media time, one reused element and no reset replay.
- Production build/TypeScript, scoped source ESLint and npm audit passed (zero vulnerabilities). Server page traces contain no Kokoro/Transformers/ONNX inference dependencies. Legacy live-mode script now explicitly selects its synthetic device voice; it was updated but not rerun in this task.

### Local owner listening demo

Launch: `npm run demo -- --voice`, then open `http://127.0.0.1:3199/voice`. The dedicated page is clearly labelled Mock Demo/local voice acceptance and uses existing fixtures exclusively, even through the normal Live Tutor UI. The launcher inherits no application credentials; no Gemini connection occurs.

Choose Meet Nomi, continue through the existing connection/audio steps, then Start Lesson. Greeting and initial question use accepted clips while preparation runs. Submit “I'm lost” for dynamic Heart narration. Type while it prepares, toggle voice, and select Settings → Start New Run while speaking. Reset must silence it immediately. The default `/` Mock Demo remains available without any model download.

For local test scripts, use Python Playwright and the Chromium executable from the existing Node Playwright dependency. A WebKit install uses `PLAYWRIGHT_SKIP_BROWSER_GC=1 python -m playwright install webkit` to preserve other cached engines. Browser tests never use the hosted application or Gemini. Generated measurements/listening samples stay outside Git.

### Dependencies and publication limitation

Pinned kokoro-js1.2.1 and Transformers.js3.8.1; lockfile fixes transitive versions. Narrow patched native-only dependency overrides (sharp0.35.6, tar8.0.2) eliminate advisories; Next's existing sharp version is retained. Native ONNX/image paths are not used or traced into app server functions. Model weights remain outside Git and deployment bundles.

Kokoro JS/Transformers and the phonemizer wrapper declare Apache2.0; ONNX Runtime declares MIT. The phonemizer embeds eSpeak NG, whose upstream engine is GPL3.0. Its corresponding-source/notices and distribution implications require review before a later public release; wrapper metadata alone does not settle embedded-engine obligations. No project license change or distribution approval is implied by this local implementation. See ATTRIBUTION.md.

## Original TASK20A assessment (historical proposal)

Design assessment only. No runtime, dependency, asset or hosted change. Inspected release654b8e0; working tree initially clean. No inference benchmark, new audio rendering or device acceptance was performed.

## Verified existing voice

Mock Demo uses Kokoro82M v1.0, American English female Heart (`af_heart`), kokoro-onnx0.4.7, CPU ONNX Runtime, en-us. Original renderer survives locally and its expected model/voice-file checksums match actual files:

- model.onnx325532387bytes, SHA256 `7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5`.
- voices.bin SHA256 `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d`.

Effective settings: synthesize speed0.90/1.05 (~0.857143), then linear interpolation reading samples at1.05-step positions; this raises pitch by1.05 and gives the intended0.90 pace. It is not merely a TTS speed0.90 call. Renderer replaces Nomi with Nohmee and the exact floor expression with spoken prose. PCM is clipped to[-1,1], converted to16-bit and encoded mono MP3,24kHz,64kbps, encoder quality2. Existing68 clips total2005056bytes. No model/voice weights are bundled in the release. See ATTRIBUTION.md and work/demo/narration/README.md.

Root cause: LessonWorkspace passes clip sources for demo responses, but live calls play(text) without a clip. useNomiVoice therefore reaches SpeechSynthesisUtterance and an installed device voice, rate0.90/pitch1.05/volume1. Those settings cannot select Kokoro. Existing audio element reuse preserves onboarding gesture unlock; generation fencing/abort stop stale playback and recognition. Board and narration share reply authorization but are not word-level time-aligned.

## Recommended architecture

One lazy, client-only Kokoro worker plus the existing narration controller. Keep accepted MP3s for onboarding and all matching scripted replies in both modes. Generate only unmatched server-authorized live guidance locally, using the same Heart voice, spoken-text normalization,0.857143 synthesis speed and1.05 PCM resampling. Model/phonemizer/parity must be checked against the reference renderer before claiming identical audible quality. Same voice preset is feasible; bit-identical waveforms across quantization, phonemizers and inference backends are not guaranteed.

Candidate: kokoro-js1.2.1 (registry metadata), Transformers.js and ONNX Runtime Web; lock exact compatible transitive versions during implementation. Upstream supports WASM/WebGPU and sentence streaming. Use WASM Q8 first for broad reach, FP32 as fidelity reference and optional WebGPU path; upstream currently recommends FP32 for WebGPU. Do not download multiple variants automatically. Load only af_heart, not the whole voice inventory. Small sentence chunks avoid model token truncation and bound PCM memory.

Serve worker/runtime application code on the existing site. Fetch immutable, hash-verified model/voice artifacts directly from the existing public upstream Hugging Face repository, with versioned browser cache. No inference service or learner-text upload; upstream sees download/network metadata. Review redirect origins/CORS/CSP and licenses; no Hugging Face account/token required. Upstream loader uses mutable defaults for some assets: pin both model and voice fetches explicitly rather than assume a top-level revision option covers everything. Remote model availability is a dependency, not a free availability guarantee.

## Practical limits

| Area | Assessment |
| --- | --- |
| Download | Q8 model92.4MB, FP32 model326MB, FP16 model163MB. Heart alone522kB. JS/WASM/phonemizer add downloads; exact transfer size requires a build measurement. Q4 is305MB in this export, so its name does not imply a smaller download. |
| Cold load | At10Mbps, model-only lower bounds are~74s Q8/~261s FP32; at50Mbps~15s/~52s. Add network overhead, decoding, compilation, session creation and first synthesis. No measured first-audio target promised. |
| Warm latency | Cache removes repeat model transfer, not model initialization or synthesis. Measure first sentence and real-time factor with actual short/long binary-search guidance. Generate one sentence ahead while the current one plays. |
| Memory | File size is not runtime memory. Q8 may still use hundreds of MB; budget a provisional300MB–1GB+ working-set envelope for runtime/activations/copies. FP32/WebGPU can require more. These are planning estimates, not measurements or a hard upper bound. One session/worker, bounded sentence queue, transferable buffers, prompt disposal. |
| Mobile | WASM is the compatibility baseline; WebGPU needs runtime adapter/operator checks, not user-agent checks. Current ORT support table does not promise iOS WebGPU. Physical iPhone/Safari and midrange Android must pass time/memory/thermal/background-resume checks. Device WebGPU availability alone does not prove Kokoro support. |
| Threads | Start single-threaded WASM in an application worker. WASM multithreading needs cross-origin isolation; avoid introducing site-wide COOP/COEP for this minimal change. UI responsiveness does not imply faster inference. |
| Cache | Versioned Cache API/IndexedDB model files; browser may evict them or deny storage, especially private browsing. Check storage estimates, show progress and recover failed downloads. Cache models/voice only persistently; keep learner-derived text/audio memory-only. |
| Vercel | Browser inference adds no TTS function CPU/invocations. Existing Node function standard bundle limit250MB uncompressed already excludes bundling326MB FP32. Current app tutor handlers retain60s limits; do not put generation there. Hobby transfer100GB/fast-origin10GB makes serving model downloads through Vercel costly in allowance:~1000 cold Q8 downloads alone would be92.4GB before runtime/other site traffic. Direct upstream artifact fetching avoids that site egress. No paid resources or new hosting required. |

Q8 is a candidate only: if the owner hears a material difference, use the matching FP32 configuration where viable, or leave dynamic narration unavailable on that device. Do not regenerate/change the accepted clips merely to conceal parity differences. Universal identical voice on every mobile device cannot be promised under these constraints.

## Minimal implementation plan, after approval

1. Local parity/performance spike with synthetic existing tutor sentences: pin package/model/voice versions and compare Q8/WASM and FP32/reference. Match pitch processing, phonemization, Nomi pronunciation and algorithm notation. Record actual downloads, cold/warm first audio, memory/thermal behavior and real-time factor; obtain owner audible acceptance.
2. Add a small worker/adapter under lib/voice; extend the existing controller only. Feed authorized guidance after validated response commit, never raw provider output, prompts or learner text. Preserve existing MP3 routing/authorization; reuse the unlocked audio element and voice/mute preference. Trigger preparation after Meet Nomi; no large model download when muted. Initial fixed question still plays exactly once from its existing clip in either mode.
3. Keep request/reply generation IDs through load, synthesis and playback. Reset/exit/lesson change immediately pauses audio, clears queue/URLs and cancels recognition; discard late worker output. Cooperative cancellation may not interrupt an ONNX kernel: terminate the worker if needed, accepting model reload on the next run. No overlapping playback, unintended submit or hidden browser-voice substitution. Preserve playback/replay/preview states; accessible loading/download failure and typing remain complete.
4. Keep board rendering responsive while speech prepares. Associate audio chunks and board work with the same reply/version; reuse existing drawing lifecycle. Reset fences both. No word-level synchronization redesign. Limit preparation queue and surface a delayed/unavailable voice state rather than block the composer indefinitely.
5. Focused tests only: initial-once/muted entry, live synthetic dynamic reply, notation, sequential playback, worker failure and stale-result rejection, reset mid-download/inference/audio, manual voice choice, mobile keyboard/layout and existing board lifecycle. Then physical mobile and owner audible A/B acceptance. No Gemini generation is needed. Inspect build to ensure model weights/server TTS dependencies are absent from server bundles.

## Sources and licensing

- [Kokoro JS upstream usage](https://raw.githubusercontent.com/hexgrad/kokoro/main/kokoro.js/README.md): browser-local model, WASM/WebGPU and streaming.
- [Model files and precision sizes](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), [Heart voice file](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/main/voices/af_heart.bin).
- [ORT browser support](https://onnxruntime.ai/docs/get-started/with-javascript/web.html), [threading/worker options](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html).
- [Browser storage eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
- [Vercel function limits](https://vercel.com/docs/functions/limitations), [Hobby allowances](https://vercel.com/docs/plans/hobby).

Retain existing Kokoro Apache2.0 model attribution and renderer MIT notice; browser package, phonemizer, ONNX/Transformers dependencies and any bundled voice artifact need their own exact-version notice review. No project-wide licensing grant is inferred. No install, model download, inference, implementation, push or deployment occurred in this task.
