import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { GuidanceResult } from "../../ai/guide";
import type { Transition } from "../../tutoring/types";
import { projectionMatchesVersion, projectionSchema } from "../../tutoring/projection";
import { checked, PersistenceError } from "./crypto";
export type { ReplayProjection } from "../../tutoring/projection";

export function validateProjection(input: unknown, expectedVersion: number, code: "invalid_input" | "invalid_result") {
  const projection = checked(projectionSchema, input, code);
  if (!projectionMatchesVersion(projection, expectedVersion)) throw new PersistenceError(code);
  return projection;
}

/** Takes guidance already validated by the existing application service. */
export function projectTurn(transition: Transition, guidance: GuidanceResult, expectedVersion: number) {
  const submitted = transition.run.turns.at(-1)?.submission;
  if (!transition.accepted || !submitted) throw new PersistenceError("invalid_input");
  const projection = validateProjection({
    response: guidance.response,
    guidance: guidance.guidance,
    source: {
      assessment: submitted.kind === "message" && submitted.text.trim() ? "gemini" : "rule_based",
      guidance: guidance.source,
      fallback: guidance.fallback,
    },
  }, expectedVersion, "invalid_input");
  const policy = transition.response;
  const action = projection.response.action;
  // Guidance may personalize summary prose. The policy still owns the label,
  // trace, counters and every action and disclosure decision.
  const checkedAction = "summary" in action && "summary" in policy.action &&
      action.summary.label === policy.action.summary.label
    ? { ...action, summary: policy.action.summary } : action;
  if (!isDeepStrictEqual({ ...projection.response, action: checkedAction }, policy)) {
    throw new PersistenceError("invalid_input");
  }
  return projection;
}
