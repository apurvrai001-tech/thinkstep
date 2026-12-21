# ThinkStep

**Teach, don't tell.** ThinkStep helps beginners explain Binary Search. Nomi asks for your reasoning, gives one hint at a time, and sketches the next idea on a shared whiteboard. The run ends with an understanding summary and one practice recommendation.

Try the hosted Mock Demo at [thinkstep-nine.vercel.app](https://thinkstep-nine.vercel.app).

## Run the Mock Demo locally

Install dependencies with `npm ci` on Node.js 24. Then launch the demo with one command.

```sh
npm run demo
```

Open [the Mock Demo](http://127.0.0.1:3199). It runs on localhost using scripted assessment and in-memory sessions. Setup requires no API key, database, Redis account, or microphone. Press **Ctrl+C** to stop it.

![Nomi’s Mock Demo showing the tutor, shared Binary Search whiteboard, and two hints](docs/images/demo-desktop.jpg)

[See the mobile solution and summary](docs/images/demo-mobile.jpg).

## Try a lesson

1. Select **Meet Nomi**, **Check audio**, and **Start Lesson**. Find **31** in `[3, 8, 12, 17, 23, 31, 38, 42, 56]`. On a phone, select **Open conversation** to access the composer.
2. Type “I would move the high boundary below the midpoint.” Nomi asks which boundary should move and adds a board cue.
3. Type “I moved low to 5 but think the new midpoint is 7.” Nomi gives a second hint. You can mark up the board while you work.
4. Submit a third attempt or choose **Show solution**. Review the worked trace, summary, and suggested next exercise. **Start New Run** clears the conversation and whiteboard.

### Check audible playback

Select **Meet Nomi** to hear the greeting. In **Check audio**, keep **Nomi · bundled neural voice** selected and use **Hear Nomi** to preview it. The picker also offers installed English voices. Tutor voice starts enabled. Submit “I’m lost” to hear a reply, then open **Settings → Start New Run** while it plays. Listen for clear words and immediate silence on reset. The typing path works with Tutor voice turned off. The default demo narration uses bundled audio generated locally from the fixed script. Lesson audio follows the authorized reply for the current turn. Learner text stays out of the recordings.

## What it demonstrates

- **A bounded tutoring loop.** Three submissions, up to two hints, and a fresh learner response between hints. A correct trace ends the run early.
- **A shared whiteboard.** Nomi's hints and worked trace use validated drawing actions. Learner ink supports undo, redo, and erasing.
- **Evidence-based feedback.** The learner sees an understanding label and one next step. The deterministic policy decides when to reveal the worked solution.
- **Optional voice in the standard workspace.** Nomi prefers installed local English voices. Browser dictation fills an editable draft for explicit submission, and typing remains available. Mock Demo uses typed input and plays bundled neural narration by default.

## Architecture

The demo recordings use the Heart voice from Kokoro v1.0. The published v1.1.0 release includes 68 locally generated MP3 clips totaling about 2 MB. See [audio attribution and licensing](docs/ATTRIBUTION.md). [Kokoro model card](https://huggingface.co/hexgrad/Kokoro-82M)

v1.1.1 adds on-device Heart narration for dynamic responses. The browser client has an owner-approved [scoped GPLv3 grant](LICENSE), with MIT build-support permissions and upstream terms preserved. Its eSpeak NG engine has a [pinned build recipe](work/voice-engine/README.md), [license notices](public/nomi-engine/NOTICE.html) and [corresponding source](public/nomi-engine/source.tar.gz). Physical-phone memory/autoplay remain unverified. Live Tutor stays disabled until project-wide quota reconciliation supports a renewed authority.

See [the architecture notes](ARCHITECTURE.md) and [security notes](SECURITY.md).

```mermaid
flowchart LR
    UI["Nomi workspace"] --> API["Tutor API v2"]
    API --> Assessment["Server-side assessment"]
    Assessment --> Policy["Deterministic tutoring policy"]
    Policy --> Projection["Validated response"]
    Projection --> Chat["Chat and summary"]
    Projection --> Board["Whiteboard"]
    Projection --> Voice["Optional browser playback"]
```

The Concept Card defines the exercise and expected trace. The policy owns turns, hint budgets, completion, and solution disclosure. The workspace validates each response before rendering it. The standalone Mock Demo supplies rule-based assessments to the same policy. The standard server source includes a Gemini adapter, PostgreSQL session storage, and Redis admission checks for the staged v2 design.

| Directory | Responsibility |
| --- | --- |
| `app/`, `components/` | Next.js routes, onboarding, lesson, and responsive workspace |
| `lib/tutoring/`, `lib/board/`, `lib/voice/` | Policy, response validation, whiteboard actions, and browser voice |
| `lib/ai/`, `lib/server/` | Provider boundary, v2 orchestration, admission, and repository |
| `work/demo/` | Isolated localhost demo, fixtures, and browser acceptance |
| `public/` | Nomi portrait and favicon |

**Stack:** Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, Zod, Canvas, Web Speech API, Vitest, and Playwright. The staged server uses the Gemini SDK, PostgreSQL, and Redis.

## Verification and limitations

Release verification covers lint, strict TypeScript, the production build, automated tutoring and narration tests, and disclosure regressions. The updated Mock Demo passed at 1,440, 1,024, and 390 px with zero external requests. See [Testing](TESTING.md) for the scope and results.

- The Mock Demo uses one Binary Search exercise and scripted assessment. It recognizes labeled traces, pipe-delimited tables, ranges such as `0..8`, and common exercise questions. Open-ended language can fall outside its rules.
- The owner accepted the bundled narration after listening and confirmed immediate silence on reset. Installed voice quality varies. Physical microphone transcription remains unverified.
- Live Tutor requires healthy automated retention and current project quota authority; it closes automatically when either is unavailable. Authority requires reconciliation at Pacific-day rollover. Core live acceptance passed in 5.21 seconds; recommendation personalization remains partial. Mock Demo remains credential-free. Actual Function billing is unverified; Free suitability uses conditional workload estimates. See [v1.1.0 notes](docs/RELEASE-v1.1.0.md).

ThinkStep began at PromptWars × PW IOI. The frozen [competition repository](https://github.com/apurvrai001-tech/thinkstep) preserves the original entry in Git history. The existing Vercel site hosts the portfolio Mock Demo.
