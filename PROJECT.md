# ThinkStep product specification

**Status:** Existing product specification with unresolved interpretation below. Architecture and schema proposals are documented separately and remain DRAFT until approved.

Teach, Don't Tell. Help beginners explain Binary Search through contextual assessment, misconception detection, progressive hints and evidence-based feedback. The official Binary Search Concept Card is the sole learning authority.

## Practice and assessment

Keep the array [3, 8, 12, 17, 23, 31, 38, 42, 56] and target 31 visible throughout every run. Ask for initial low/high, each middle index and element, boundary updates after comparisons, final index and number of middle elements inspected.

| Iteration | Low | High | Mid | Value | Decision |
|---|---:|---:|---:|---:|---|
| 1 | 0 | 8 | 4 | 23 | Set low = 5 |
| 2 | 5 | 8 | 6 | 38 | Set high = 5 |
| 3 | 5 | 5 | 5 | 31 | Target found |

Final index 5; three middle elements inspected. Accept equivalent prose and tables. Accept the official sample correct answer without demanding additional theory beyond the reasoning it demonstrates.

## Run policy

Every submitted learner message consumes one of three turns. Empty, off-topic and injection-style submissions get neutral redirects and consume zero hints. Requests to override policy are distinct from legitimate requests to see the solution.

A correct answer ends the run immediately. Treat partial answers as incorrect for flow and target the missing reasoning. Turn 1 may ask one neutral clarification for missing information. Any clue-bearing response counts as a hint. Give up to two progressively more informative hints, limited to one if clarification was used. An explicit legitimate solution request consumes the current turn, reveals the worked solution and ends the run. Reveal the solution and summary after an unsuccessful final attempt. Never accept a fourth turn. Start New Run resets counters, clarification, assessment and conversation state.

**Open interpretation for owner/organizer confirmation.** The historical rule proposed a neutral redirect followed by the worked solution on a third empty, off-topic or injection-style submission. Confirm whether that is intended. Current uncommitted policy behavior may differ; inspect STATE.md and the actual working tree before relying on this rule. No change to the frozen public submission is implied.

| Understanding label | Evidence |
|---|---|
| Demonstrated Understanding | Correct before receiving any hint |
| Developing | Correct after one or more hints |
| Getting Started | Required the worked solution |

Neutral clarification preserves the understanding level. Explain each completed run's label with evidence and give exactly one relevant next step based on the observed gap or a Concept Card extension. Exclude arbitrary mastery percentages.

## Architecture and delivery

Generative AI powers natural-language assessment, misconception detection, contextual hints, evidence-based feedback and personalized recommendations. A deterministic state machine owns counters, clarification limits, permitted actions, reveal authorization, labels, completion and reset. The provider cannot extend a run or override policy. Use ephemeral anonymous state, server-only credentials and runtime validation. Do not collect or persist personal or sensitive learner information.

Mandatory delivery includes the grounded AI tutoring loop, secure server-side integration, interaction limits, worked solution, understanding summary, recommendation, reset, automated tests and public deployment without authentication. Defer animated worked solutions and multilingual tutoring until the core is verified. Exclude authentication, analytics, permanent profiles, unrelated topics, arbitrary learner-code execution, databases and microservices.

PromptWars × PW IOI, 5 December 2026: 180 minutes from reveal. Start from an empty event-time repository without templates or clones. Use a single branch, public GitHub repository below the 10 MB target and eligible no-cost services. Submit once. Freeze the repository and deployment at the deadline.

## Evaluation areas

1. Problem Alignment and Learning Experience
2. AI and Prompt Design
3. Code Quality and Architecture
4. Security and Privacy
5. Testing and Reliability
6. Accessibility and Usability
7. Deployment and Live Demonstration
8. Documentation and Clarity

Tie-breaking order: AI and Prompt Design, Problem Alignment and Learning Experience, Testing and Reliability, then final jury decision. No weights are assumed.
