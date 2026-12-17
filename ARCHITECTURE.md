# ThinkStep architecture

The Next.js workspace keeps the current session, draft, and pending submission in memory. It sends versioned requests and validates each returned projection before updating the conversation and board. The Concept Card and worked trace stay server-side. The deterministic tutoring policy owns the turn and hint budgets, completion, disclosure, and understanding label. One policy projection scopes chat, speech, and the shared whiteboard.

The standalone localhost demo serves the same workspace with a v2 fixture service. Its scripted assessment feeds the real tutoring policy and its sessions live in process memory. The launcher builds a temporary application from the required UI, policy, fixtures, and assets. Its narration route checks the current server-authorized reply and serves pre-rendered sentence clips. Three public clips cover onboarding and the initial prompt.

The hosted homepage uses the same demo workspace and assessment. Its dedicated API authenticates bounded submission histories with a short-lived receipt, so functions can replay a history across instances and derive the same deterministic reply. Narration is served from the authenticated projection.

The staged v2 source uses opaque session capabilities, a PostgreSQL repository and guarded replay, Redis admission and Gemini assessment and guidance. The portfolio build enables the existing fresh-staging guard and ships empty service pins. The demo needs no configured infrastructure. The PostgreSQL migrations included here document the staged schema and stay outside the demo setup.
