# ThinkStep
**Teach, Don't Tell.**

## Project overview
A Binary Search learning companion for PromptWars × PW IOI featuring the **Nomi** workspace. ThinkStep pairs a server-authoritative deterministic tutoring state machine with Google Gemini semantic assessment and misconception-targeted guidance.

- **Public production URL:** https://thinkstep-nine.vercel.app
- **Public GitHub repository:** https://github.com/apurvrai001-tech/thinkstep

## Problem statement
A learner may find the target yet struggle to explain which comparison justified discarding half the array.

## Proposed solution
Assess the learner's trace semantically against the authoritative Concept Card, identify the earliest reasoning gap, guide with progressive Socratic hints and non-spoiling whiteboard cues, and release the worked trace and evidence-based understanding summary only when authorized by the deterministic policy.

## Challenge alignment
The official Concept Card supplies the exercise (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`), reference trace, and boundaries of the teaching material. See [PROJECT.md](PROJECT.md).

## Core features and implementation status
| Available in source & production | Future scope |
|---|---|
| Nomi interactive workspace (onboarding, dual-canvas whiteboard, voice/text input, accessible mobile conversation drawer), deterministic tutoring policy, Gemini assessment and guidance, evidence-grounded rule-based fallback summaries, default/personal key modes, encrypted run tokens with anonymous `runId`/`turnVersion`, tutoring API, and 139 automated tests | Multilingual tutoring and distributed token revocation store |

## Tutoring interaction flow
The domain accepts up to three submissions per run. A correct trace ends the run immediately (`Demonstrated Understanding` with 0 hints, `Developing` after 1+ hints). Clarifying on the first turn leaves one hint available. An explicit `Show Solution` request, semantic `solution_request`, or unsuccessful third attempt reveals the authorized worked trace (`Getting Started`). `Start New Run` resets all state via `/api/tutor/start`.

## AI architecture and prompt design
- **Assessment (`thinkstep-assessment-v1`):** Server-side Gemini structured JSON assessment grounded in the Concept Card, verifying verbatim substring `evidence` quotes.
- **Guidance (`thinkstep-guidance-v2`):** Receives only `conceptCard.principles`, `visibleExercise`, `trustedTask`, and untrusted learner evidence (never `referenceTrace` or `referenceResult`). Uses `unsafeText()` defense-in-depth, whitespace-normalized quote verification, and single-action `nextStep` validation while preserving natural explanations and Level 1 guiding questions.
- **Deterministic policy & fallback (`lib/tutoring/`):** Owns submission/hint/clarification counters, understanding labels, worked-solution authorization, and evidence-grounded rule-based fallback summaries (`makeSummary`).

## Technology stack
Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS v4, `@google/genai`, Zod v4, Vitest with V8 coverage, Playwright, and ESLint.

## Repository structure
- `app/`: Root layout, global styles, page, and API routes (`/api/tutor/start`, `/api/tutor/submit`, `/api/gemini/validate`).
- `components/`: Nomi UI (`TutorWorkspace`, `Onboarding`, `LessonWorkspace`, `Whiteboard`, `BrandMark`).
- `lib/tutoring/`: Client-safe `exercise.ts`, `schemas.ts`, `types.ts`; `server-only` `concept-card.ts`, `policy.ts`, `summary.ts`.
- `lib/ai/`: `server-only` Gemini adapter, prompts, assessment, and guidance validation.
- `lib/server/`: `server-only` AES-256-GCM run tokens, HTTP origin/Fetch-Site/size guards, credential resolution, and service orchestration.
- `lib/board/`: Whiteboard vector stroke engine (`hershey` 2.1.7) and non-spoiling board-action authorization.

## Getting started
With Node 24.x and npm, run `npm ci`, then `npm run dev` (or `npm run build && npm run start`).

## Environment configuration
Configure `GEMINI_API_KEY`, `GEMINI_MODEL`, and a 32-byte hex `RUN_STATE_SECRET` in ignored `.env.local` (and Vercel production environment variables). Default server mode requires no learner API key; optional personal Gemini keys are kept in React memory only and sent over HTTPS/localhost via `x-gemini-api-key` without falling back to the server credential.

## Testing and verification
Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:coverage`, and `npm run build`.
- **Automated tests:** 10 test files, 139/139 tests passing; `npm audit --audit-level=high` reported 0 vulnerabilities; `gitleaks` found 0 leaks.
- **Verification record:** See [STATE.md](STATE.md) for local and production verification evidence.

## Security and privacy
- Server-side `GEMINI_API_KEY` and `RUN_STATE_SECRET`; personal keys live in memory only and never enter `localStorage`, `sessionStorage`, cookies, URLs, prompts, or run tokens.
- Run tokens use `aes-256-gcm` with AAD (`thinkstep-run-v1`), random 12-byte IV, anonymous `runId`, `turnVersion` check, 30-minute TTL, and full replay through `evaluateTransition()`.
- `readJson()` enforces same-origin (`Origin` + `Sec-Fetch-Site`), `application/json`, and a 73,728-byte body cap.

## Accessibility
- English document language, main landmark, keyboard-accessible settings dialog (`Escape` + Tab focus trap), `aria-live` status updates, `prefers-reduced-motion` support, and conditional `inert` + focus restoration on the mobile conversation drawer.

## Deployment
Publicly hosted on Vercel at https://thinkstep-nine.vercel.app (free Hobby tier, auto-deployed from `main`).

## Known limitations
- **Stateless token replay:** Without a free distributed KV store configured, previously issued valid tokens remain replayable within the 30-minute TTL.
- **No distributed per-IP rate limiting:** Public endpoints rely on platform/provider quota limits.
- **Missing binary portrait:** `public/nomi-tutor.png` was absent from the source archive (Git LFS pointer); a graceful `BrandMark` sun-panel fallback is rendered.
- **Heuristic AI safeguards:** `unsafeText()` is defense-in-depth, not complete prompt-injection immunity.
- **Specification assumption:** Third-turn invalid inputs redirect and then release the worked solution (`final_invalid`) pending organizer confirmation.
