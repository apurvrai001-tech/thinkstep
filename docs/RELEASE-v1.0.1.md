# ThinkStep v1.0.1

The lesson workspace now stays within the desktop viewport as messages grow. Conversation history scrolls independently, follows new responses near the bottom, and preserves manual scrollback. The whiteboard keeps its own scrolling and the mobile conversation drawer adapts to keyboard resizing.

This release also fixes Send, Show Solution and finger drawing on HTTP LAN addresses. These actions now generate cryptographically random UUIDs with the browser API available on those origins. Narration, reset and policy-authorized solution disclosure continue through the existing Mock Demo.

The owner passed all seven physical-phone acceptance checks. Release verification covers the production build, lint, focused ID/client/board regressions, touch-enabled mobile interactions and desktop scrolling. CI and secret scanning verify the published commit.

Open [ThinkStep](https://thinkstep-nine.vercel.app). The original v1.0.0 tag and production deployment remain available for rollback.
