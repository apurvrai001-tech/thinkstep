import "server-only";
import { z } from "zod";
import { assessmentSchema } from "../../tutoring/schemas";
import type { Turn } from "../../tutoring/types";
import { PersistenceError } from "./crypto";

// Evidence refers to UTF-16 offsets in the original MAC-authenticated submission.
export function packAssessment({ submission, assessment }: Turn) {
  if (!("evidence" in assessment)) return assessment;
  const text = submission.kind === "message" ? submission.text : "";
  return { ...assessment, evidence: assessment.evidence.map(({ quote }) => {
    const start = text.indexOf(quote);
    if (start < 0) throw new PersistenceError("invalid_input");
    return [start, quote.length];
  }) };
}

export function unpackAssessment(submission: Turn["submission"], data: unknown): Turn["assessment"] {
  if (typeof data !== "object" || data === null) throw new PersistenceError("invalid_result");
  let restored = data;
  if ("evidence" in data) {
    const text = submission.kind === "message" ? submission.text : "";
    const ranges = z.array(z.tuple([z.number().int().nonnegative(), z.number().int().min(1).max(500)])).max(8).safeParse(data.evidence);
    if (!ranges.success) throw new PersistenceError("invalid_result");
    restored = { ...data, evidence: ranges.data.map(([start, n]) => {
      if (start+n > text.length) throw new PersistenceError("invalid_result");
      return { quote: text.slice(start,start+n) };
    }) };
  }
  const result = z.union([assessmentSchema,z.strictObject({outcome:z.literal("empty")})]).safeParse(restored);
  if (!result.success) throw new PersistenceError("invalid_result");
  return result.data;
}
