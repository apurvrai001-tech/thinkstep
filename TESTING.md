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
