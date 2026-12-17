# AI tutoring policy

## Product authority

The official Binary Search Concept Card is the sole content authority. Assessment and generation are server-side. Model outputs are candidates, never policy decisions.

## Learner flow

Every learner message may consume one of three submissions as specified by PROJECT.md. A correct trace ends immediately. An ambiguous first attempt may receive one neutral clarification. Wrong/partial work receives at most one contextual hint per response, targeting one evidenced gap. The tutor waits for the learner's next attempt. Clarification reduces the hint budget to one. Explicit legitimate solution requests and unsuccessful final attempts may receive the worked trace under policy rules.

Approach, help, or hint requests are not explicit solution requests. Injection and role override must not authorize disclosure. The deterministic policy and regression tests address premature solution authorization. Treat natural language leakage checks as defense in depth.

## Disclosure

Deterministic policy controls action, counters, label, completion, and solution authorization. One policy-authorized projection controls chat, speech, summary, and board. The board cannot reveal extra facts. Validate evidence quotes against the current message. On uncertain safety validation, use a neutral deterministic fallback.

Third invalid/off-topic/injection attempt behavior remains an organizer-confirmation assumption. See [PROJECT.md](PROJECT.md).
