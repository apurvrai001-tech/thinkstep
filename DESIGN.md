# Design system and frontend direction

## Ownership

Nomi is the visual reference for onboarding, lesson shell, chat, whiteboard presentation, motion and avatar placement. ThinkStep is the foundation for application state, tutor policy, API, credential handling and authorized board actions.

## Verified Nomi integration findings

Nomi is already a Next.js App Router export. Its image references use `/nomi-tutor.png`, but the supplied extracted source contains a 132-byte Git LFS pointer, not a PNG. The object was not recovered in the checked source/remotes per the prior audit. Supplied screenshots show the intended portrait but are not the original binary. The initial baseline rendered a BrandMark fallback. Do not claim avatar restoration until the original binary is available and verified.

Nomi uses Tailwind, inline SVG, canvas, Hershey strokes and Next fonts. Monaco is declared in the reference project but no usage was found. Payload and Figma CMS packages are not required for the tutoring UI and are out of scope unless a content-management need is approved.

## Integration mapping — proposed

| Nomi | ThinkStep | Direction |
|---|---|---|
| TutorWorkspace | TutorWorkspace | Adapt shell and onboarding |
| Onboarding | Onboarding | Preserve ThinkStep credential boundary and accessibility |
| LessonWorkspace | LessonWorkspace | Port presentation while retaining ThinkStep state/API |
| Whiteboard | Whiteboard + board modules | Keep allowlisted ThinkStep actions and disclosure scope |
| Nomi API and CMS | ThinkStep API | Do not copy as authoritative backend |

No new UI package is currently justified. Maintain accessible fallback, reduced motion, focus behavior and a text alternative for canvas state. The current application uses the owner-supplied portrait crop in `public/nomi-tutor.png`, with `NomiPortrait` as the shared image wrapper. The extracted archive still contains an LFS pointer, so the exact original binary remains unverified.

## Adopted visual standards

The supplied Website Design Prompts document is a reference collection rather than an implementation specification. ThinkStep adopts the following principles where they fit the Nomi identity.

- Keep a small, named visual token set for night, paper, sun, cyan, ink, muted text, borders and focus states. Add new colors only when a product state requires them.
- Preserve the existing Nomi typography hierarchy. Display text carries the learning experience, compact metadata uses the existing mono treatment, and body text stays readable at mobile widths.
- Keep the avatar, lesson card, whiteboard and conversation panel visually coherent across onboarding and lesson states. Preserve supplied asset proportions and use `object-fit` intentionally.
- Make each interaction communicate its state. Tutor listening, thinking, speaking and drawing states need a visible label or status change. Hover effects cannot be the only way to understand an action.
- Use animation for entry, drawing, voice state and feedback. Every animation needs a lifecycle cleanup, a reduced-motion path, and a bounded duration or cancellation condition.
- Use responsive layout changes at the existing breakpoints. The conversation drawer, whiteboard controls and avatar must remain keyboard reachable and usable at narrow widths without horizontal scrolling.
- Treat supplied images and SVGs as product assets. Verify decoding, intrinsic dimensions, network loading, alt text, crop behavior and failure fallback before calling an asset restored.
- Prefer CSS and existing browser APIs for small transitions. Add GSAP, Paper.js, Split-Type, custom cursors, noise filters or external image hosts only when a concrete ThinkStep interaction requires them and the dependency has passed review.

The following rules from the reference are rejected for ThinkStep. A single-file Vite export would discard the existing Next.js boundaries. Unsplash-hosted images would weaken deterministic asset delivery and add an external dependency. Forced palette changes, generic pricing sections, decorative cursor effects, mandatory magnetic buttons, 80,000-particle visuals and unconditional scroll pinning do not support the tutoring task. The reference's fixed radius, font and library requirements do not override the existing Nomi design or accessibility requirements.

## Interaction and animation review record

Before an approved UI change, record the intended state transition, the keyboard and touch behavior, the reduced-motion behavior, the cleanup mechanism and the asset failure state. Review the normal, loading, provider failure, empty, completed, reset and narrow viewport states. A design review does not approve backend, database or deployment work.

## Task 05 portrait

Both reference components use the same static image. The owner-supplied onboarding capture yielded a lossless 1288×1024 RGBA crop excluding its caption and top border. The narrow reference includes a red marker over the face. Both application placements now reuse the clean crop with centered cover sizing, descriptive alt text, and the existing fallback panel. The original LFS object's exact bytes remain unavailable. Browser screenshots confirmed the onboarding and desktop lesson drawing views.

## Task 10 onboarding portrait framing

The onboarding portrait uses the unchanged 1288 × 1024 PNG as a full-panel cover layer at 88% of the original scale. Intersecting horizontal and vertical gradients feather the outer edges into the sun background. The lower gradient fades the image beneath the caption, and the tablet crop is positioned slightly higher to keep the eyes clear. The onboarding layout, image proportions, alt text and fallback remain intact. The lesson placement is unchanged.

## Task 14C interaction behavior

The existing avatar, onboarding steps, lesson layout, responsive conversation drawer and whiteboard stay in place. The Gemini step describes the server connection. The conversation displays retry and recovery controls inside the existing error panel. While the current result is uncertain, the original draft stays visible and the retry button is the only way to submit that turn. A start or reset opens a fresh lesson. Voice feedback about unavailable microphone support is separate from the tutor transcript.

## TASK18A workspace scroll design

Constrain the desktop lesson shell to the viewport with shrinkable grid and flex children. Conversation history and whiteboard pages own independent scrolling. The composer and headers remain outside the history scroller. Follow incoming responses only while the learner stays within 80 pixels of the bottom, and resume following after a reset or a return to the bottom. Mobile keeps its page layout and conversation drawer, with the drawer positioned inside the visual viewport when the keyboard resizes it. Use immediate scroll adjustments, preserve entry and board animations, and remove resize listeners and observers on exit.
