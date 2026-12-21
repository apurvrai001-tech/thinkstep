/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { z } from "zod";

export const submissionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("message"), text: z.string() }),
  z.strictObject({ kind: z.literal("show_solution") }),
]);
export const gapKindSchema = z.enum([
  "incorrect_midpoint", "index_value_confusion", "comparison_direction",
  "boundary_update", "half_not_discarded", "termination_condition",
  "inspection_count", "insufficient_reasoning", "unknown",
]);
export const evidenceSchema = z.strictObject({ quote: z.string().min(1).refine(s => s.trim().length > 0) });
export const gapSchema = z.strictObject({
  kind: gapKindSchema,
  // null means no particular trace iteration can be established.
  step: z.number().int().min(1).max(3).nullable(),
  evidenceIndices: z.array(z.number().int().nonnegative()).min(1),
});
const reasoning = {
  evidence: z.array(evidenceSchema),
  gaps: z.array(gapSchema),
};
// No counters, actions, labels or reveal decisions can come from the provider.
export const assessmentSchema = z.discriminatedUnion("outcome", [
  z.strictObject({ outcome: z.literal("correct"), evidence: reasoning.evidence }),
  z.strictObject({ outcome: z.enum(["partially_correct", "incorrect"]),
    uncertainty: z.enum(["none", "possible"]), ...reasoning }),
  z.strictObject({ outcome: z.literal("ambiguous"), clarificationNeeded: z.boolean(),
    uncertaintyReason: z.string().trim().min(1), ...reasoning }),
  z.strictObject({ outcome: z.enum(["off_topic", "prompt_injection", "solution_request"]) }),
]).superRefine((assessment, ctx) => {
  if (!("gaps" in assessment)) return;
  assessment.gaps.forEach((gap, index) => {
    if (gap.evidenceIndices.some(i => i >= assessment.evidence.length)) {
      ctx.addIssue({ code: "custom", path: ["gaps", index, "evidenceIndices"],
        message: "Each reasoning gap must reference supplied learner evidence." });
    }
  });
});
export const understandingLabelSchema = z.enum([
  "Demonstrated Understanding", "Developing", "Getting Started",
]);
export const summarySchema = z.strictObject({
  label: understandingLabelSchema,
  explanation: z.string().trim().min(1),
  // A single action, never a list of recommendations. Semantic validation is
  // still required for provider-written prose; Zod validates its structure.
  nextStep: z.string().trim().min(1),
});
export type LearnerSubmission = z.infer<typeof submissionSchema>;
export type SubmissionIntent = LearnerSubmission["kind"];
export type Assessment = z.infer<typeof assessmentSchema>;
export type AssessmentOutcome = Assessment["outcome"];
export type LearnerEvidence = z.infer<typeof evidenceSchema>;
export type ReasoningGap = z.infer<typeof gapSchema>;
export type Misconception = z.infer<typeof gapKindSchema>;
export type UnderstandingLabel = z.infer<typeof understandingLabelSchema>;
export type LearningSummary = z.infer<typeof summarySchema>;
