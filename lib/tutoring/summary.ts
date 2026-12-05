import { summarySchema, type LearningSummary, type Misconception } from "./schemas";
import type { TerminationReason } from "./types";

const recommendations: Record<Misconception, string> = {
  incorrect_midpoint: "Practice calculating the middle index from the current low and high values.",
  index_value_confusion: "Practice matching each array index to the value stored there.",
  comparison_direction: "Practice choosing which half remains from comparing the middle value with the target.",
  boundary_update: "Practice updating low or high by one past the inspected middle index.",
  half_not_discarded: "Practice discarding the half that cannot contain the target after each comparison.",
  termination_condition: "Practice identifying the iteration at which the target is found.",
  inspection_count: "Practice counting one inspected middle element per iteration.",
  insufficient_reasoning: "Practice writing the boundary values and comparison decision at each iteration.",
  unknown: "Write one complete trace with the middle index and comparison at each iteration.",
};

export function makeSummary(label: LearningSummary["label"], reason: TerminationReason,
  gap: Misconception | null, hintsUsed: number): LearningSummary {
  const explanation = reason === "correct"
    ? `Your practice answer was assessed as correct after ${hintsUsed} hint(s).`
    : reason === "solution_requested"
      ? "You requested the worked solution before a correct practice answer was established."
      : "No complete correct practice answer was established within three submissions; the worked solution is provided.";
  return summarySchema.parse({ label, explanation,
    nextStep: gap === null && reason === "correct"
      ? "Explain why each discarded half cannot contain the target in your completed trace."
      : recommendations[gap ?? "unknown"] });
}
