import { expect, it, vi } from "vitest";
import { guide, unsafeText } from "./guide";
import { ProviderError } from "./provider";
import { createRun, evaluateTransition } from "../tutoring/policy";
import { gapKindSchema } from "../tutoring/schemas";

const unavailable = () => new ProviderError("unavailable", "http_status", 503);

it.each(gapKindSchema.options.flatMap(gap => [503, 504].map(status => ({ gap, status }))))(
  "$status fallback stays within the authorized $gap hint scope", async ({ gap, status }) => {
  const text = "I need help with this binary search step.";
  let state = createRun();
  for (const level of [1, 2] as const) {
    const transition = evaluateTransition(state, { kind: "message", text }, {
      outcome: "incorrect", uncertainty: "none", evidence: [{ quote: text }],
      gaps: [{ kind: gap, step: null, evidenceIndices: [0] }],
    });
    const generate = vi.fn().mockRejectedValue(new ProviderError("unavailable", "http_status", status));
    const reply = await guide(transition, undefined, generate);
    expect(reply.response).toEqual(transition.response);
    expect(reply).toMatchObject({ source: "rule_based", fallback: true, fallbackReason: status === 504 ? "provider_gateway_timeout" : "provider_unavailable" });
    expect(reply.guidance).toMatch(/^Rule-based fallback:/);
    expect(reply.guidance.length).toBeLessThanOrEqual(400);
    expect(unsafeText(reply.guidance, true)).toBe(false);
    expect(reply.response.workedSolutionAuthorized).toBe(false);
    expect(reply.response.hintsUsed).toBe(level);
    expect(generate).toHaveBeenCalledTimes(1);
    state = transition.run;
  }
});

it.each([
  new ProviderError("quota", "http_status", 429),
  new ProviderError("configuration", "http_status", 403),
  new ProviderError("timeout", "sdk_timeout"),
  new ProviderError("unavailable", "transport"),
  new ProviderError("unavailable", "http_status", 500),
  new ProviderError("timeout", "local_deadline"),
  new ProviderError("quota", "http_status", 504),
  Object.assign(new Error("denied"), { status: 503, code: "admission_unavailable" }),
  Object.assign(new Error("fenced"), { code: "lease_lost" }),
])("keeps admission, quota, lease and other errors fail closed", async error => {
  const text = "Help me start.";
  const transition = evaluateTransition(createRun(), { kind: "message", text }, {
    outcome: "incorrect", uncertainty: "none", evidence: [{ quote: text }],
    gaps: [{ kind: "insufficient_reasoning", step: null, evidenceIndices: [0] }],
  });
  await expect(guide(transition, undefined, vi.fn().mockRejectedValue(error))).rejects.toBe(error);
});

it("does not generate for explicit authorized solution or alter the disclosure decision", async () => {
  const transition = evaluateTransition(createRun(), { kind: "show_solution" });
  const generate = vi.fn().mockRejectedValue(unavailable());
  const reply = await guide(transition, undefined, generate);
  expect(reply.response).toEqual(transition.response);
  expect(reply.response.workedSolutionAuthorized).toBe(true);
  expect(generate).not.toHaveBeenCalled();
});
