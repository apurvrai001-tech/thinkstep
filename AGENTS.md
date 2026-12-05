# ThinkStep engineering instructions

Read PROJECT.md and STATE.md before making changes. Inspect the working tree and preserve user edits and working functionality. Implement only the assigned task, in complete, testable vertical slices. Follow the approved architecture and avoid unrelated changes and dependencies. Stop at the assigned boundary.

Keep UI, application state, tutoring policy and provider communication in separate, small modules. Use strict TypeScript. Validate untrusted requests and structured AI responses at runtime. Application logic enforces tutoring rules deterministically. Keep credentials server-side and report provider failures honestly. Design responsive, accessible loading, empty, success and failure states where applicable.

After each implementation task:

1. Check every acceptance criterion against the actual implementation.
2. Run relevant automated tests.
3. Run lint and type checking.
4. Check for regressions through the normal entry points.
5. Review security and accessibility implications.
6. Record observed results and unresolved checks in STATE.md.
7. Report changed files, commands, outcomes and limitations. Never fabricate functionality, tests, coverage or performance.
8. Stop and await the next assignment.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
