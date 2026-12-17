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

## TASK18A workspace scrolling — local implementation

Reproduced the overflow with a long submission. At a 900 px viewport height, the page grew to 1,488 px and the composer bottom reached 1,453 px. The lesson shell and portrait used only minimum heights, letting the conversation determine desktop grid height. The old response effect also scrolled history to the end unconditionally.

Changed LessonWorkspace and Whiteboard height constraints, reserved space for narration controls, and added independent history follow behavior. Desktop shell and rows now fit the viewport. History follows while within 80 px of its end, preserves manual scrollback, and resumes following on reset. Observers handle content and container resizing and are disconnected on exit. The mobile drawer uses visual viewport height and inset for keyboard geometry.

Updated DESIGN.md, DECISIONS.md and TESTING.md. Added work/workspace-scroll.mjs for long messages, animated replies, geometry, independent board scrolling, history following, manual scrollback, mobile resize and reset.

| Check | Verdict | Evidence |
| --- | --- | --- |
| Desktop bounds and scrolling | PASS | Production-browser checks at 1,440 × 900, 1,024 × 768 and 1,024 × 540 kept page and composer inside the viewport and preserved board/header geometry through long submissions. |
| History following and reset | PASS | Long submissions, manual scrollback, return to bottom and fresh reset checked at all five viewport sizes. |
| Whiteboard and narration | PASS | Internal board scrolling remained usable. Local mobile smoke verified animated writing, bundled audio playback and cancellation on reset. |
| Zoom reflow | PASS | 720 × 450 CSS viewport exercised reflow equivalent to 200% zoom from 1,440 × 900. Native browser zoom UI was not manipulated. |
| Mobile keyboard | PARTIAL | 390 px mobile layout, reduced viewport and overlay visualViewport keyboard fixtures passed. A physical phone keyboard was not tested. |
| Build and code checks | PASS | Production build, TypeScript and lint passed. git diff --check passed. |
| Security scope | PASS | Changes are confined to layout, scrolling, tests and documentation. No provider, credential, policy, API or infrastructure changes. |

The mobile regression initially submitted the next draft before the preceding drawing cycle settled. Its synchronization now waits for the drawing cycle and uses the visible Send button. The isolated mobile rerun passed. Work remains uncommitted in the publication worktree at 3b38361, pending owner review.

## TASK18A-MOBILE-FIX — LAN touch defects fixed locally

Reproduced all three physical-phone failures on the HTTP LAN URL with a touch-enabled browser. Send, Show Solution and a finger stroke each threw “crypto.randomUUID is not a function.” The LAN context reported isSecureContext false, randomUUID undefined, and getRandomValues available. The drawing exception occurred after pointer capture and before creating a stroke. The submission exception occurred while constructing the pending request.

Added lib/browser-id.ts using crypto.getRandomValues and UUID v4 bit rules. Reused it in lib/tutoring/client.ts and components/lesson/Whiteboard.tsx. Updated work/demo/launch.mjs to copy the helper. Added focused UUID and touch regression checks. No changes to event routing, overlays, canvas coordinate mapping, touch-action, keyboard positioning or authorization were required by the reproduced cause.

| Check | Verdict | Evidence |
| --- | --- | --- |
| Reasoning submission | PASS | Real taps in a mobile Chromium context on HTTP LAN produced a policy-authorized hint. The keyboard-adjusted Send button owned its center hit target. |
| Show Solution | PASS | Touch activation returned workedSolutionAuthorized true and rendered the trace and final index. |
| Finger drawing | PASS | CDP touch gestures reached canvas with pointerType touch, changed canvas pixels, enabled undo and survived redo. Drawing kept board scroll position stable. |
| Independent scrolling | PASS | A finger gesture scrolled conversation history. In Scroll whiteboard mode, pointer-events released the canvas and a swipe scrolled the board. |
| Desktop and lifecycle | PASS | 1,024 px mouse drawing passed. Bundled narration played, and reset stopped playback and cleared the draft, solution and ink. |
| Build and regressions | PASS | Production build including TypeScript, lint, 27 focused ID/client/board tests, and git diff --check passed. |
| Security | PASS | IDs retain cryptographic randomness using getRandomValues. No credential, provider, API policy or infrastructure changes. |
| Physical phone | PARTIAL | Updated localhost and LAN servers are running for owner acceptance. Physical keyboard behavior remains subject to that check. |

Changes remain local and uncommitted in the existing publication worktree at 3b38361.

## TASK18A release acceptance

The owner approved all seven physical-phone acceptance checks and authorized v1.0.1 publication to the existing GitHub repository and Vercel project. The acceptance supersedes the earlier physical-phone verification limitations recorded above. The release keeps v1.0.0 as the rollback reference.

The v1.0.1 release reran 27 focused UUID/client/board tests, touch-enabled HTTP LAN acceptance including desktop drawing, all five animated workspace scroll cases, and lint. The owner passed all seven physical-phone checks. Staged and publication-file Gitleaks scans found no leaks. The local and LAN demo servers were stopped after acceptance. The v1.0.0 production rollback target is dpl_7TCbYSTC8fGLnrjtQy4wNpMSrt7N.
