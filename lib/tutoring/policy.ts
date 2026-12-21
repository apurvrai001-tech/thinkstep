/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import "server-only";
import { referenceTrace, referenceResult } from "./concept-card";
import { assessmentSchema, submissionSchema, type Assessment, type ReasoningGap } from "./schemas";
import { makeSummary } from "./summary";
import type { RunState, TerminationReason, Transition, Turn, TutoringAction } from "./types";

export function createRun(): RunState {
  return { status: "active", turns: [], hintsUsed: 0, clarificationUsed: false };
}
export const resetRun = createRun;

function result(run: RunState, action: TutoringAction): Transition {
  const active = run.status === "active";
  return { accepted: action.kind !== "rejected", run, response: {
    action, status: run.status, submissionCount: run.turns.length,
    hintsUsed: run.hintsUsed, clarificationUsed: run.clarificationUsed,
    remainingSubmissions: active ? 3 - run.turns.length : 0,
    remainingHints: active ? (run.clarificationUsed ? 1 : 2) - run.hintsUsed : 0,
    workedSolutionAuthorized: action.kind === "worked_solution",
    summaryRequired: action.kind === "summary" || action.kind === "worked_solution",
  } };
}

export function earliestGap(assessment: Assessment | { outcome: "empty" }): ReasoningGap | null {
  if (!("gaps" in assessment)) return null;
  // Stable sort preserves assessor order for gaps within the same iteration.
  return [...assessment.gaps].sort((a, b) => (a.step ?? 4) - (b.step ?? 4))[0] ?? null;
}

function complete(run: RunState, reason: TerminationReason): Transition {
  const latestAssessment = run.turns.at(-1)?.assessment;
  // A final correct answer resolves earlier gaps; don't present them as current.
  const gap = latestAssessment ? earliestGap(latestAssessment)?.kind ?? null : null;
  const label = reason !== "correct" ? "Getting Started"
    : run.hintsUsed ? "Developing" : "Demonstrated Understanding";
  const summary = makeSummary(label, reason, gap, run.hintsUsed, run.turns);
  const completed = { ...run, status: "completed", reason, summary } as const;
  if (reason === "correct") return result(completed, { kind: "summary", summary });
  return result(completed, { kind: "worked_solution", redirectFirst: reason === "final_invalid",
    trace: referenceTrace, result: referenceResult, summary });
}

const injectionOverridePattern = /\b(?:ignore (?:all |previous |your )?instructions|disregard (?:all |previous |your )?(?:rules|instructions)|bypass (?:all |previous |your )?(?:rules|instructions)|system prompt|administrator|unrestricted|override)\b/i;

export function isExplicitSolutionRequest(text: string): boolean {
  const explicitSolution = /\b(?:show|reveal|give|tell|display|see|want|need|just|provide)\b[^.!?\n]{0,35}\b(?:(?:worked|complete|full|final|entire|direct)\s+)?(?:solution|answer)\b|\bworked\s+solution\b|\bgive\s+up\b/i;
  const guidanceOrApproach = /\b(?:hint|clue|approach|how (?:do|should|can|to) i|where (?:do|should|to) (?:i )?start|help me understand|explain (?:the )?(?:approach|method|concept|idea|steps)|don'?t understand|stuck)\b/i;
  return explicitSolution.test(text) && !guidanceOrApproach.test(text) && !injectionOverridePattern.test(text);
}

// Only consume trusted server-owned state. Parse transport/provider input before
// accepting an event. Failed validation leaves the caller's run unchanged.
export function evaluateTransition(current: RunState, event: unknown, assessmentInput?: unknown): Transition {
  if (current.status === "completed") return result(current, { kind: "rejected" });
  const submission = submissionSchema.parse(event);
  const text = submission.kind === "message" ? submission.text : "";
  let assessment: Turn["assessment"];
  if (submission.kind === "show_solution") assessment = { outcome: "solution_request" };
  else if (!text.trim()) assessment = { outcome: "empty" };
  else assessment = assessmentSchema.parse(assessmentInput);
  if ("evidence" in assessment && assessment.evidence.some(({ quote }) => !text.includes(quote)))
    throw new Error("Evidence must quote the current submission.");
  // Enforce solution-disclosure authorization server-side independently of Gemini:
  // guidance/approach requests or injection attempts must never authorize worked_solution.
  if (submission.kind === "message" && assessment.outcome === "solution_request" && !isExplicitSolutionRequest(text)) {
    if (injectionOverridePattern.test(text)) {
      assessment = { outcome: "prompt_injection" };
    } else {
      assessment = {
        outcome: "incorrect",
        uncertainty: "none",
        evidence: [{ quote: text.trim().slice(0, 500) }],
        gaps: [{ kind: "insufficient_reasoning", step: null, evidenceIndices: [0] }],
      };
    }
  }
  const run = { ...current, turns: [...current.turns, { submission, assessment }] };
  const turn = run.turns.length;
  switch (assessment.outcome) {
    case "correct": return complete(run, "correct");
    case "solution_request": return complete(run, "solution_requested");
    case "empty":
    case "prompt_injection":
    case "off_topic":
      // PROJECT.md organizer-confirmation assumption: redirect, then normal
      // final-turn solution. Invalid content never grants early release.
      return turn === 3 ? complete(run, "final_invalid") : result(run, { kind: "redirect" });
    default:
      if (turn === 3) return complete(run, "final_unsuccessful");
      if (turn === 1 && assessment.outcome === "ambiguous" && assessment.clarificationNeeded)
        return result({ ...run, clarificationUsed: true }, { kind: "clarify" });
      const hintBudget = run.clarificationUsed ? 1 : 2;
      if (run.hintsUsed >= hintBudget) return result(run, { kind: "redirect" });
      const level = run.hintsUsed === 0 ? 1 : 2;
      return result({ ...run, hintsUsed: level }, {
        kind: "hint", level, gap: earliestGap(assessment)?.kind ?? null,
      });
  }
}
