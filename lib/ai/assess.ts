import "server-only";
import { z } from "zod";
import { assessmentSchema } from "../tutoring/schemas";
import type { RunState } from "../tutoring/types";
import { generateJson, ProviderError } from "./provider";
import { assessmentPrompt } from "./assessment-prompt";
import { contextualHelpGap } from "./contextual-help";
import { earliestGap } from "../tutoring/policy";

const outputSchema = z.strictObject({ assessment: assessmentSchema });
// Zod refinements remain enforced locally; JSON Schema describes structure.
const outputJsonSchema = z.toJSONSchema(outputSchema);
export async function assess(run: RunState, text: string, personalKey?: string, generate = generateJson) {
  const previousAssessment = run.turns.at(-1)?.assessment;
  const previousGap = previousAssessment ? earliestGap(previousAssessment) : null;
  const raw = await generate({ system: assessmentPrompt, schema: outputJsonSchema,
    data: { untrustedCurrentSubmission: text,
      untrustedPreviousSubmissions: run.turns.map(turn => turn.submission),
      previousValidatedGap: previousGap ? { kind: previousGap.kind, step: previousGap.step } : null }, maxOutputTokens: 1800 }, personalKey);
  const parsed = outputSchema.safeParse(raw);
  if (!parsed.success) throw new ProviderError("invalid_output", "assessment_schema");
  const assessment = parsed.data.assessment;
  if ("evidence" in assessment && (assessment.evidence.length > 8 || assessment.evidence.some(
    ({ quote }) => quote.length > 500 || !text.includes(quote)))) throw new ProviderError("invalid_output", "assessment_evidence");
  if ("gaps" in assessment && assessment.gaps.length > 8) throw new ProviderError("invalid_output", "assessment_gaps");
  // Guard the observed semantic failure for clear help-only utterances. Do
  // not reinterpret arbitrary content, injection or solution requests.
  if (assessment.outcome === "off_topic" || assessment.outcome === "ambiguous") {
    const gap = contextualHelpGap(text, previousGap?.kind);
    if (gap) return assessmentSchema.parse({
      outcome: "incorrect", uncertainty: "none", evidence: [{ quote: text.trim() }],
      gaps: [{ kind: gap, step: null, evidenceIndices: [0] }],
    });
  }
  return assessment;
}
