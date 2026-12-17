# Release state

TASK17 freezes the owner-accepted portfolio experience for v1.0.0. Accepted changes include credential-free onboarding, contextual mock guidance, collision-free board writing, voice controls and bundled Kokoro narration.

Release preparation updated README, screenshots, testing evidence, security and architecture notes, package version, audio inventory, attribution and publication instructions. The required 68 clips total 2,005,056 bytes. Model weights, generation tools, dependencies, local environment, logs, private receipts and build output are excluded.

Build, lint, typecheck, 263 unit tests and ten disclosure regressions passed. Final demo acceptance passed at 1,440, 1,024 and 390 px, including pending-audio reset and normal-motion mobile writing, with zero external requests. Production start and both credential validation modes returned 503. The owner accepted the bundled voice and confirmed immediate audible silence on reset. The working release files and intended Git history passed Gitleaks.

Publication commands are in docs/PUBLISHING.md. The annotated v1.0.0 tag identifies the reviewed local release. GitHub publication and hosted CI are pending owner authorization.

## TASK17 publication to the existing project

The owner selected the existing GitHub repository and Vercel domain. This release applies the accepted snapshot over the competition commit, with a competition backup ref planned before any main update. The hosted compatibility changes route the home page to Mock Demo, authenticate bounded histories across Vercel instances, and trace all private narration clips into the function bundle. Live tutor and Gemini routes retain their safeguards.

| Release check | Result | Evidence |
| --- | --- | --- |
| Target and rollback | PASS | Vercel CLI verified the linked Git repository, production branch, public alias and ready pre-release deployment named in docs/PUBLISHING.md. |
| Request and audio authorization | PARTIAL | Three browser viewport runs passed with bundled audio. The animated run timed out before the trailing HTTP authorization checks. |
| Provider isolation | PARTIAL | The browser used mock routes and recorded zero external requests. The hosted Gemini check was after the animated case and did not run. |
| Build and regression | PASS | Production build with TypeScript, lint, 263 unit tests, ten disclosure cases and npm audit passed. |
| Visitor privacy | PASS | The hosted demo uses typed input, bounded signed session history and fixed narration. No provider or persistence service is called by the hosted demo. |

The first publication attempt stopped at the owner’s verification gate. The normal-motion mobile check timed out waiting for a tutoring response at work/demo/acceptance.mjs:183. No GitHub push or Vercel deployment occurred.

TASK17-PUBLISH-FINAL reproduced the mobile synchronization failure. The preceding request returned HTTP 200 and its reply rendered, but the next input had been populated before React cleared the previous draft. The acceptance check now waits for the reply and the drawing cycle before entering the next answer. The focused normal-motion mobile test passed with the original timeouts.
