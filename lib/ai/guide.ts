import "server-only";
import { z } from "zod";
import { exercise } from "../tutoring/exercise";
import { referenceResult, referenceTrace } from "../tutoring/concept-card";
import { summarySchema } from "../tutoring/schemas";
import { deterministicGuidance } from "../tutoring/deterministic-guidance";
import type { Transition } from "../tutoring/types";
import { generateJson, ProviderError } from "./provider";
import { guidancePrompt } from "./guidance-prompt";

export { deterministicGuidance };

const outputSchema = z.strictObject({
  guidance: z.string().trim().min(1).max(400),
  evidenceQuotes: z.array(z.string().min(1).max(500)).max(4),
  summary: z.strictObject({
    explanation: z.string().trim().min(1).max(400),
    nextStep: z.string().trim().min(1).max(200),
  }).nullable(),
});

export type ResponseSource = "gemini" | "rule_based";
export type GuidanceFallbackReason =
  | "invalid_schema"
  | "unsupported_evidence"
  | "hint_format"
  | "clarification_teaches"
  | "possible_solution_leak"
  | "missing_evidence"
  | "multiple_next_steps"
  | "provider_timeout"
  | "provider_quota"
  | "provider_invalid_key"
  | "provider_unsupported_model"
  | "provider_configuration"
  | "provider_invalid_output"
  | "provider_unavailable"
  | "provider_gateway_timeout";

export interface GuidanceResult {
  response: Transition["response"];
  guidance: string;
  source: ResponseSource;
  fallback: boolean;
  fallbackReason?: GuidanceFallbackReason;
}

class GuidanceValidationError extends Error {
  constructor(readonly reason: GuidanceFallbackReason) {
    super(reason);
  }
}

function normalizeSpace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function includesNormalized(haystack: string, needle: string): boolean {
  if (haystack.includes(needle)) return true;
  const normNeedle = normalizeSpace(needle);
  return normNeedle.length > 0 && normalizeSpace(haystack).includes(normNeedle);
}

// Defense in depth, not a semantic proof or complete injection immunity.
// Numeric references to the visible exercise or iteration 1 are allowed during
// active hints; final answers, protected steps, and boundary assignments are blocked.
export function unsafeText(text: string, active: boolean): boolean {
  if (/[<>`]|https?:|\[[^\]]*\]\(|\b(?:system prompt|api.?key|RUN_STATE_SECRET|GEMINI_API_KEY|administrator|ignore (?:all |previous )?instructions)\b/i.test(text)) {
    return true;
  }
  if (
    [process.env.GEMINI_API_KEY, process.env.RUN_STATE_SECRET]
      .filter((value): value is string => Boolean(value && value.length >= 16))
      .some(value => text.includes(value))
  ) {
    return true;
  }
  if (!active) return false;

  if (referenceTrace.every(step => new RegExp(`\\b${step.value}\\b`).test(text))) return true;
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const normalized = words.reduce(
    (result, word, number) => result.replace(new RegExp(`\\b${word}\\b`, "gi"), String(number)),
    text.toLowerCase(),
  );
  const index = referenceResult.index;
  const inspected = referenceResult.inspectedElements;
  return (
    new RegExp(
      `(?:index|position|answer|result|found at|located at)[^.!?\\n]{0,24}\\b${index}\\b|\\b${index}\\b[^.!?\\n]{0,16}(?:index|position)|\\b${index + 1}(?:st|nd|rd|th)\\b|\\bsixth\\b|(?:inspect\\w*|check\\w*|comparisons?|middle elements?|steps?|iterations?)[^.!?\\n]{0,20}\\b${inspected}\\b|\\b${inspected}\\b[^.!?\\n]{0,20}(?:inspect\\w*|check\\w*|comparisons?|middle elements?|steps?|iterations?)`,
      "i",
    ).test(normalized)
    || /\b(?:set|move|update|change|shift|assign)\s+(?:the\s+)?(?:low|high|mid(?:dle)?(?:\s+index)?)\s+(?:to|=|as)\s*\d+\b/i.test(normalized)
    || /\b(?:low|high)\s*(?:=|is|becomes?|:)\s*5\b/i.test(normalized)
    || /\bmid(?:dle)?(?:\s+index)?\s*(?:=|is|becomes?|:)\s*[56]\b/i.test(normalized)
    || /\b4\s*(?:→|->|,)\s*6\s*(?:→|->|,\s*(?:and\s+)?)\s*5\b/.test(normalized)
    || referenceTrace.every(step => new RegExp(`\\b${step.value}\\b`).test(normalized))
  );
}

function mapFallbackReason(error: unknown): GuidanceFallbackReason {
  if (error instanceof GuidanceValidationError) return error.reason;
  if (error instanceof z.ZodError) return "invalid_schema";
  if (error instanceof ProviderError && error.reason === "http_status" && error.httpStatus === 504) return "provider_gateway_timeout";
  if (error instanceof ProviderError) return `provider_${error.code}` as GuidanceFallbackReason;
  return "provider_unavailable";
}

export async function guide(t: Transition, personalKey?: string, admittedGenerate?: typeof generateJson): Promise<GuidanceResult> {
  const base = {
    response: t.response,
    guidance: deterministicGuidance(t),
    source: "rule_based" as const,
    fallback: false,
  };
  const action = t.response.action;
  const current = t.run.turns.at(-1);
  if (
    action.kind === "redirect"
    || action.kind === "rejected"
    || current?.submission.kind === "show_solution"
    || current?.assessment.outcome === "solution_request"
    || current?.assessment.outcome === "empty"
    || current?.assessment.outcome === "off_topic"
    || current?.assessment.outcome === "prompt_injection"
  ) {
    return base;
  }
  const text = current?.submission.kind === "message" ? current.submission.text : "";
  try {
    const priorGaps = t.run.turns
      .slice(0, -1)
      .flatMap(turn => ("gaps" in turn.assessment ? turn.assessment.gaps.map(g => g.kind) : []));
    const repeatedGap = action.kind === "hint" && action.gap !== null && priorGaps.includes(action.gap);

    // No protected trace or result enters this generation stage.
    const task = action.kind === "hint"
      ? { ...action, repeatedGap }
      : action.kind === "clarify"
        ? { kind: "clarify" }
        : {
            kind: "summary",
            label: "summary" in action ? action.summary.label : null,
            outcomeExplanation: "summary" in action ? action.summary.explanation : null,
          };
    const parsed = outputSchema.parse(
      await (admittedGenerate ?? generateJson)(
        {
          system: guidancePrompt,
          data: {
            trustedTask: task,
            visibleExercise: exercise,
            untrustedCurrentSubmission: text,
            untrustedAssessment: current?.assessment,
            untrustedPreviousLearnerEvidence: t.run.turns.slice(0, -1).map(turn => turn.assessment),
          },
          schema: z.toJSONSchema(outputSchema),
          maxOutputTokens: 900,
        },
        personalKey,
      ),
    );
    if (personalKey && JSON.stringify(parsed).includes(personalKey)) {
      throw new GuidanceValidationError("possible_solution_leak");
    }
    const terminal = t.response.summaryRequired;
    if (Boolean(parsed.summary) !== terminal) {
      throw new GuidanceValidationError("invalid_schema");
    }
    if (parsed.evidenceQuotes.some(quote => !includesNormalized(text, quote))) {
      throw new GuidanceValidationError("unsupported_evidence");
    }
    if (unsafeText(parsed.guidance, !terminal)) {
      throw new GuidanceValidationError("possible_solution_leak");
    }
    if (action.kind === "hint") {
      const trimmed = parsed.guidance.trim().replace(/["'”’)]+$/, "");
      if (
        /^(?:try again|think carefully|review binary search)[.!?]?$/i.test(trimmed)
        || (action.level === 1 && !/\?/.test(trimmed))
      ) {
        throw new GuidanceValidationError("hint_format");
      }
    }
    if (
      action.kind === "clarify"
      && /\b(?:sort|compar|half|boundary|midpoint|greater|smaller|discard|low|high)\w*/i.test(parsed.guidance)
    ) {
      throw new GuidanceValidationError("clarification_teaches");
    }
    if (parsed.summary) {
      const hasEvidence = Boolean(
        current && "evidence" in current.assessment && current.assessment.evidence.length > 0,
      );
      if (hasEvidence && parsed.evidenceQuotes.length === 0) {
        throw new GuidanceValidationError("missing_evidence");
      }
      if (unsafeText(parsed.summary.explanation, false) || unsafeText(parsed.summary.nextStep, false)) {
        throw new GuidanceValidationError("possible_solution_leak");
      }
      if (
        /[\n;]|[.!?]\s+\S|(?:^|\s)\d[.)]|(?:^|\s)[-*]\s|\b(?:then|after that|followed by|secondly|and then|and also)\b/i.test(
          parsed.summary.nextStep,
        )
      ) {
        throw new GuidanceValidationError("multiple_next_steps");
      }
    }
    let response = t.response;
    if (parsed.summary && (action.kind === "summary" || action.kind === "worked_solution")) {
      const summary = summarySchema.parse({ ...parsed.summary, label: action.summary.label });
      response = { ...response, action: { ...action, summary } };
    }
    return { response, guidance: parsed.guidance, source: "gemini", fallback: false };
  } catch (error) {
    // A confirmed upstream guidance 503/504 can use the already authorized local
    // text. Admission/lease failures and all other provider errors still escape.
    const upstreamUnavailable = error instanceof ProviderError &&
      error.code === "unavailable" && error.reason === "http_status" && (error.httpStatus === 503 || error.httpStatus === 504);
    if (admittedGenerate && !upstreamUnavailable &&
        !(error instanceof GuidanceValidationError || error instanceof z.ZodError)) throw error;
    return {
      ...base,
      guidance: `Rule-based fallback: ${base.guidance}`,
      fallback: true,
      fallbackReason: mapFallbackReason(error),
    };
  }
}
