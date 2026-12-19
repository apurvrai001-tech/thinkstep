import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { ProviderError, type GenerationRequest } from "../ai/provider";
import { createRun, evaluateTransition } from "../tutoring/policy";
import type { GuidanceResult } from "../ai/guide";
import type { Transition } from "../tutoring/types";
import { projectTurn } from "./postgres/projection";
import { summarySchema } from "../tutoring/schemas";
import { PersistenceError } from "./postgres/crypto";
import { tutoringOrchestration } from "./orchestration";

afterEach(() => vi.restoreAllMocks());

it.each([
  { status: 503, terminal: false, fenced: false },
  { status: 503, terminal: false, fenced: true },
  { status: 504, terminal: false, fenced: false },
  { status: 504, terminal: false, fenced: true },
  { status: 504, terminal: true, fenced: false },
  { status: 504, terminal: true, fenced: true },
])("commits $status fallback once, serializes contenders/replay (terminal=$terminal fenced=$fenced)", async ({ status, terminal, fenced }) => {
  const logs = vi.spyOn(console, "info").mockImplementation(() => {});
  const text = terminal
    ? "Start low=0 high=8, mid=4 value=23, move low=5; mid=6 value=38, move high=5; mid=5 value=31, target found at index 5, 3 middle elements inspected."
    : "I am confused about which boundary changes.";
  const prior = terminal ? createRun() : evaluateTransition(createRun(), { kind: "message", text }, {
    outcome: "incorrect", uncertainty: "none", evidence: [{ quote: text }],
    gaps: [{ kind: "boundary_update", step: null, evidenceIndices: [0] }],
  }).run;
  const lease = { owner: randomUUID(), expiresAt: new Date(Date.now() + 45000).toISOString(),
    policyVersion: "thinkstep-policy-v2", exerciseVersionId: "8", version: terminal ? 0 : 1,
    hintsUsed: terminal ? 0 : 1, clarificationUsed: false };
  let releaseGuidance!: () => void;
  let guidanceEntered!: () => void;
  const waiting = new Promise<void>(resolve => { guidanceEntered = resolve; });
  const held = new Promise<void>(resolve => { releaseGuidance = resolve; });
  let busy = false;
  let persisted: ReturnType<typeof projectTurn> | undefined;
  let committed = 0;
  const turn = { sessionId: randomUUID(), requestId: randomUUID(), capability: "synthetic-capability",
    expectedVersion: terminal ? 0 : 1, submission: { kind: "message" as const, text },
    priorSubmissions: terminal ? [] : [{ kind: "message" as const, text }] };
  const repo = {
    reserve: vi.fn(async (input: typeof turn) => {
      if (input.requestId !== turn.requestId) return { status: "conflict" };
      if (persisted) return { status: "replay", projection: persisted };
      if (busy) return { status: "busy" };
      busy = true;
      return { status: "reserved", lease, state: prior };
    }),
    complete: vi.fn(async (received: typeof lease, transition: Transition, guidance: GuidanceResult) => {
      expect(received).toBe(lease);
      if (fenced) throw new PersistenceError("fenced");
      persisted = projectTurn(transition, guidance, terminal ? 0 : 1);
      committed++;
      busy = false;
      return { projection: persisted };
    }),
    fail: vi.fn(), startSession: vi.fn(),
  } as unknown as Parameters<typeof tutoringOrchestration>[0];
  const admission = {
    start: vi.fn(async () => ({ allowed: true as const })),
    submit: vi.fn(async () => ({ allowed: true as const })),
    providerCall: vi.fn(async () => ({ allowed: true as const })),
  };
  const generate = vi.fn(async (request: GenerationRequest) => {
    if ("untrustedPreviousSubmissions" in (request.data as object)) {
      if (terminal) return { assessment: { outcome: "correct", evidence: [{ quote: "mid=4 value=23, move low=5" }] } };
      return { assessment: { outcome: "incorrect", uncertainty: "none", evidence: [{ quote: text }],
        gaps: [{ kind: "boundary_update", step: null, evidenceIndices: [0] }] } };
    }
    guidanceEntered();
    await held;
    throw new ProviderError("unavailable", "http_status", status);
  });
  const service = tutoringOrchestration(repo, admission, generate, "8", "thinkstep-policy-v2");
  const active = service.submit(null, turn);
  await waiting;
  await expect(service.submit(null, turn)).rejects.toMatchObject({ status: 409, code: "busy" });
  await expect(service.submit(null, { ...turn, requestId: randomUUID() })).rejects.toMatchObject({ status: 409, code: "conflict" });
  releaseGuidance();
  if (fenced) {
    await expect(active).rejects.toMatchObject({ status: 409, code: "lease_lost" });
    expect(committed).toBe(0);
    expect(repo.fail).not.toHaveBeenCalled();
  } else {
    const reply = await active;
    expect(reply.source).toEqual({ assessment: "gemini", guidance: "rule_based", fallback: true });
    expect(reply.guidance).toMatch(/^Rule-based fallback:/);
    if (terminal) {
      expect(reply.response).toMatchObject({ status: "completed", action: { kind: "summary",
        summary: { label: "Demonstrated Understanding" } }, hintsUsed: 0, submissionCount: 1,
        workedSolutionAuthorized: false, remainingSubmissions: 0 });
      if (reply.response.action.kind !== "summary") throw Error("Expected terminal summary");
      const summary = summarySchema.parse(reply.response.action.summary);
      expect(summary.explanation).toContain("mid=4 value=23, move low=5");
      expect(summary.nextStep).toBe("Explain why each discarded half cannot contain the target in your completed trace.");
      expect(summary.nextStep).not.toMatch(/[;\n]|[.!?]\s+\S/);
      expect(repo.complete).toHaveBeenCalledWith(lease, expect.anything(), expect.anything(), "trace_discarded_half_extension");
    } else {
      expect(reply.response).toMatchObject({ action: { kind: "hint", level: 2 }, hintsUsed: 2,
        submissionCount: 2, workedSolutionAuthorized: false });
    }
    expect(reply.boardActions).not.toHaveLength(0);
    expect(await service.submit(null, turn)).toEqual(reply);
    expect(committed).toBe(1);
    expect(repo.fail).not.toHaveBeenCalled();
  }
  const events = logs.mock.calls.map(call => JSON.parse(call[0]));
  expect(events.filter(e => e.event === "provider")).toEqual([
    expect.objectContaining({ stage: "assessment", outcome: "ok", retry: false }),
    expect.objectContaining({ stage: "guidance", outcome: "error", status, retry: false }),
  ]);
  expect(events.filter(e => e.event === "stage")).toHaveLength(2);
  expect(events.filter(e => e.event === "fallback")).toHaveLength(fenced ? 0 : 1);
  if (!fenced) {
    expect(events).toContainEqual(expect.objectContaining({ event: "fallback", reason: status === 504 ? "provider_504" : "provider_503" }));
    expect(events.filter(e => e.event === "replay")).toHaveLength(1);
  }
  for (const privateValue of [text, turn.sessionId, turn.requestId, turn.capability, lease.owner]) {
    expect(JSON.stringify(events)).not.toContain(privateValue);
  }
  expect(generate).toHaveBeenCalledTimes(2);
  expect(admission.providerCall).toHaveBeenCalledTimes(2);
  expect(admission.submit).toHaveBeenCalledTimes(1);
});
