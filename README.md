# ThinkStep
**Teach, Don't Tell.**

## Project overview
A Binary Search learning companion for PromptWars × PW IOI. The current build displays the project introduction.

## Problem statement
A learner may find the target yet struggle to explain which comparison justified discarding half the array.

## Proposed solution
Assess the learner's trace and use its first missing or mistaken step to guide a progressive hint.

## Challenge alignment
The official Concept Card supplies the exercise, reference trace and boundaries of the teaching material. See [PROJECT.md](PROJECT.md).

## Core features and implementation status
| Available in source | Planned |
|---|---|
| Responsive introduction, development configuration and CI workflow | AI assessment, hints, clarification, worked solution, evidence-based summary and restart |

## Tutoring interaction flow
Planned runs accept up to three submissions. A correct trace ends the run. Clarifying on the first turn leaves one hint available. A legitimate solution request or an unsuccessful final attempt leads to the worked solution.

## AI architecture and prompt design
Planned server-side Gemini prompts will use the Concept Card and the learner's attempt. The server will validate structured output. Application logic owns counters, permitted actions and understanding labels.

## Technology stack
Next.js App Router, React, strict TypeScript and Tailwind CSS. The manifest includes Google Gen AI, Zod, Vitest with V8 coverage, Playwright Test and ESLint.

## Repository structure
The shell lives in app/. The GitHub Actions workflow lives in .github/workflows/. AGENTS.md defines contributor instructions, PROJECT.md records requirements and STATE.md records verification.

## Getting started
With Node 24.x and npm, run `npm ci`, then `npm run dev`. Open the local URL printed by Next.js.

## Environment configuration
The shell requires no credentials. The empty entries in .env.example document future server configuration. Keep local values in an ignored .env.local file.

## Testing and verification
Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Use `npm run test:coverage` once behavioral tests exist. Use `npm start` to serve a production build. See [STATE.md](STATE.md) for observed outcomes.

## Security and privacy
The shell accepts no learner input and makes no provider requests. CI includes dependency auditing and a Git history secret scan.

## Accessibility
The introduction uses an English document language, a main landmark, one heading and responsive typography.

## Deployment
Vercel is the intended host, subject to eligible no-cost terms. Public deployment is pending.

## Screenshots and demonstration
The local introduction is the only demonstration currently available.

## Known limitations
Tutoring and provider integration are pending. The final-turn redirect interpretation awaits organizer confirmation.

## Future scope
After core verification, consider an animated trace and multilingual tutoring.
