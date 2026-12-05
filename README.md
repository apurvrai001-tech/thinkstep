# ThinkStep
**Teach, Don't Tell.**

## Project overview
A Binary Search learning companion for PromptWars × PW IOI. The current build displays the project introduction; the tutoring API is implemented and covered by mocked tests. Live Gemini verification is pending.

## Problem statement
A learner may find the target yet struggle to explain which comparison justified discarding half the array.

## Proposed solution
Assess the learner's trace and use its first missing or mistaken step to guide a progressive hint.

## Challenge alignment
The official Concept Card supplies the exercise, reference trace and boundaries of the teaching material. See [PROJECT.md](PROJECT.md).

## Core features and implementation status
| Available in source | Planned |
|---|---|
| Responsive introduction, deterministic tutoring policy, Gemini assessment and guidance, encrypted run tokens, tutoring API and behavioral tests | Interactive tutoring workspace and live provider verification |

## Tutoring interaction flow
The domain accepts up to three submissions per run. A correct trace ends the run. Clarifying on the first turn leaves one hint available. A legitimate solution request or an unsuccessful final attempt leads to the worked solution.

## AI architecture and prompt design
Server-side Gemini assessment uses the Concept Card and the learner's attempt. The server validates structured assessment and guidance output. Application logic owns counters, permitted actions and understanding labels.

## Technology stack
Next.js App Router, React, strict TypeScript and Tailwind CSS. The manifest includes Google Gen AI, Zod, Vitest with V8 coverage, Playwright Test and ESLint.

## Repository structure
The shell lives in app/. The tutoring domain lives in lib/tutoring/; only exercise.ts, schemas.ts and type-only contracts are client-safe. Reference content and policy are server-only. Serialize only transition.response, never private transition.run. The GitHub Actions workflow lives in .github/workflows/. AGENTS.md defines contributor instructions, PROJECT.md records requirements and STATE.md records verification.

## Getting started
With Node 24.x and npm, run `npm ci`, then `npm run dev`. Open the local URL printed by Next.js.

## Environment configuration
The shell requires no credentials. To use the tutoring API, configure `GEMINI_API_KEY` and a 32-byte hex `RUN_STATE_SECRET` in ignored `.env.local`. The optional `GEMINI_MODEL` defaults to `gemini-2.5-flash-lite`. The current local model override is `gemini-flash-latest`. See [STATE.md](STATE.md) for the API contract, live smoke commands and verification status.

## Testing and verification
Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Use `npm run test:coverage` for domain coverage. Use `npm start` to serve a production build. See [STATE.md](STATE.md) for observed outcomes.

## Security and privacy
The API accepts bounded JSON and calls Gemini server-side. Run tokens encrypt private learner history and expire after 30 minutes. Previously issued valid tokens remain replayable until expiry. CI includes dependency auditing and a Git history secret scan.

## Accessibility
The introduction uses an English document language, a main landmark, one heading and responsive typography.

## Deployment
Vercel is the intended host, subject to eligible no-cost terms. Public deployment is pending.

## Screenshots and demonstration
The local introduction is the only demonstration currently available.

## Known limitations
The interactive tutoring UI and live Gemini verification are pending. The final-turn redirect interpretation awaits organizer confirmation.

## Future scope
After core verification, consider an animated trace and multilingual tutoring.
