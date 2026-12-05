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
