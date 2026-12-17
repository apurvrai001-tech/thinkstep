# Testing ThinkStep

Use Node.js 24 and install with `npm ci`. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.

For browser acceptance, install Chromium with `npx playwright install chromium`. Start `npm run demo` and run `node work/demo/acceptance.mjs` in another terminal.

## v1.0.0 release verification

The final release passed lint, production build including TypeScript validation, 263 Vitest tests and ten disclosure regressions on Node.js 24.22.3 and Next.js 16.5.0. The audio coverage tests exercise all misconception families, repeated difficulty, capability checks, current-version checks and the authorized terminal replies.

Mock Demo acceptance passed at 1,440, 1,024 and 390 px with zero external requests. It covers onboarding, default bundled narration, progressive hints, board updates, authorized solution, summary and reset. A normal-motion mobile run covers all three trace iterations and scrolling. Reset checks include a narration request delayed in transit. Synthetic screenshots were refreshed for the release.

The owner manually accepted the bundled neural voice and confirmed immediate audible silence on reset. Earlier device voices Karen and Moira failed that listening check. Browser-native regression fixtures covered installed voice selection, editable dictation, permission errors, active and queued speech, stale callbacks, reset, exit and mobile typing. Physical microphone transcription remains unverified.

The release inventory contains 68 MP3s. [Audio manifest](docs/audio-manifest.json) records the bytes and SHA-256 of every clip. [Attribution](docs/ATTRIBUTION.md) records generation settings and upstream licensing.

Git history and the intended publication files are scanned with Gitleaks before the tag is created. Repository checks exclude environment files, generated builds, dependencies, receipts, private endpoints and diagnostic logs. The GitHub workflow will run after publication.

Earlier native PostgreSQL and Redis checks are historical evidence. Live Gemini remains blocked by the documented credential exposure and project quota gate. Live service quality and production readiness are outside this release.

## Workspace scroll regression

With a local production server running at localhost:3301, run `node work/workspace-scroll.mjs`. The focused check submits long learner messages through the hosted mock policy with animations enabled, checks desktop bounds and geometry, verifies automatic following and preserved scrollback, exercises internal whiteboard scrolling, and resets each run. It covers 1,440 × 900, 1,024 × 768, 1,024 × 540, 720 × 450 and 390 × 844 CSS-pixel viewports. The 720 × 450 case represents 200% browser zoom reflow from a 1,440 × 900 window. Mobile checks simulate a resized viewport and an overlay keyboard through visualViewport. The owner subsequently approved the physical-phone keyboard and interaction checks.

## Physical-phone defect regression

Run `THINKSTEP_TOUCH_URL=http://<LAN-address>:3302 node work/mobile-touch.mjs` against the updated local server. The test uses a mobile context with hasTouch and isMobile enabled, taps for UI controls, and CDP touch gestures for drawing and scrolling. It checks submission with a simulated overlay keyboard, solution authorization and rendering, canvas touch-action and hit targets, finger ink, undo/redo, board scrolling, conversation scrolling, narration and reset. It also checks desktop drawing at 1,024 px.

The LAN test reproduced three crypto.randomUUID exceptions before the fix and passed afterward with isSecureContext false and crypto.randomUUID absent. The owner passed all seven physical-phone checks before authorizing v1.0.1.

## v1.0.1 release evidence

The owner approved all seven physical-phone acceptance checks. Release preparation passed 27 focused UUID, client and board tests, touch-enabled LAN acceptance, desktop pointer drawing at 1,024 px, all five workspace scroll cases and lint. Publication-file and staged secret scans found zero leaks. The final production build includes strict TypeScript validation. Both local demo servers were stopped after acceptance.
