/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import type { Assessment, LearnerSubmission, LearningSummary, Misconception } from "./schemas";
import type { referenceTrace, referenceResult } from "./concept-card";
export type { Assessment, AssessmentOutcome, LearnerSubmission, SubmissionIntent,
  LearnerEvidence, ReasoningGap, Misconception, UnderstandingLabel, LearningSummary } from "./schemas";

export type TerminationReason = "correct" | "solution_requested" | "final_unsuccessful" | "final_invalid";
export interface Turn {
  readonly submission: LearnerSubmission;
  readonly assessment: Assessment | { outcome: "empty" };
}
interface History {
  readonly turns: readonly Turn[];
  readonly hintsUsed: number;
  readonly clarificationUsed: boolean;
}
export type RunState = History & (
  | { readonly status: "active" }
  | { readonly status: "completed"; readonly reason: TerminationReason; readonly summary: LearningSummary }
);
export type TutoringAction =
  | { kind: "hint"; level: 1 | 2; gap: Misconception | null }
  | { kind: "clarify" | "redirect" | "rejected" }
  | { kind: "summary"; summary: LearningSummary }
  | { kind: "worked_solution"; redirectFirst: boolean; trace: typeof referenceTrace;
      result: typeof referenceResult; summary: LearningSummary };

export interface Transition {
  readonly accepted: boolean;
  // Trusted server-owned state, never accept it directly from an untrusted client.
  readonly run: RunState;
  // Only serialize response: no assessment history or unapproved solution.
  readonly response: {
    action: TutoringAction;
    status: RunState["status"];
    submissionCount: number;
    hintsUsed: number;
    clarificationUsed: boolean;
    remainingSubmissions: number;
    remainingHints: number;
    workedSolutionAuthorized: boolean;
    summaryRequired: boolean;
  };
}
