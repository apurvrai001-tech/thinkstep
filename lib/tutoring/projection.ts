/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { z } from "zod";
import { gapKindSchema, summarySchema } from "./schemas";

const hints = z.number().int().min(0).max(2);
const traceStep = z.strictObject({
  step: z.number().int().min(1).max(256),
  low: z.number().int().min(0).max(255),
  high: z.number().int().min(0).max(255),
  mid: z.number().int().min(0).max(255),
  value: z.number().int().min(-2147483648).max(2147483647),
  decision: z.string().min(1).max(100),
});
const actionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("hint"), level: z.union([z.literal(1), z.literal(2)]), gap: gapKindSchema.nullable() }),
  z.strictObject({ kind: z.literal("clarify") }),
  z.strictObject({ kind: z.literal("redirect") }),
  z.strictObject({ kind: z.literal("summary"), summary: summarySchema }),
  z.strictObject({ kind: z.literal("worked_solution"), redirectFirst: z.boolean(),
    trace: z.array(traceStep).min(1).max(256), summary: summarySchema,
    result: z.strictObject({ index: z.number().int().min(0).max(255), inspectedElements: z.number().int().min(1).max(256) }) }),
]);
const sourceSchema = z.enum(["gemini", "rule_based"]);

export const projectionSchema = z.strictObject({
  response: z.strictObject({
    action: actionSchema,
    status: z.enum(["active", "completed"]),
    submissionCount: z.number().int().min(1).max(3),
    hintsUsed: hints,
    clarificationUsed: z.boolean(),
    remainingSubmissions: z.number().int().min(0).max(2),
    remainingHints: hints,
    workedSolutionAuthorized: z.boolean(),
    summaryRequired: z.boolean(),
  }),
  guidance: z.string().min(1).max(400),
  source: z.strictObject({ assessment: sourceSchema, guidance: sourceSchema, fallback: z.boolean() }),
});
export type ReplayProjection = z.output<typeof projectionSchema>;

export function projectionMatchesVersion(projection: ReplayProjection, expectedVersion: number) {
  const r = projection.response;
  const terminal = r.action.kind === "summary" || r.action.kind === "worked_solution";
  const hintBudget = r.clarificationUsed ? 1 : 2;
  return !(r.submissionCount !== expectedVersion + 1 || (r.status === "completed") !== terminal ||
      r.hintsUsed > hintBudget || r.summaryRequired !== terminal || r.workedSolutionAuthorized !== (r.action.kind === "worked_solution") ||
      (!terminal && r.submissionCount === 3) ||
      r.remainingSubmissions !== (terminal ? 0 : 3 - r.submissionCount) ||
      r.remainingHints !== (terminal ? 0 : hintBudget - r.hintsUsed));
}
