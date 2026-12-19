import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emitHealth, observeRequest, observeStage, type HealthEvent } from "./health";
import { tutorApi } from "./tutor-api";
import { OrchestrationError, tutoringOrchestration } from "./orchestration";

beforeEach(() => vi.spyOn(console, "info").mockImplementation(() => {}));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
const events = () => vi.mocked(console.info).mock.calls.map(call => JSON.parse(call[0]));

it("admits only strict bounded metadata and rejects private fields and arbitrary strings", () => {
  const secrets = ["private learner text", "secret credential", "bearer capability", "encrypted payload"];
  for (const value of secrets) {
    emitHealth({ event: "replay", private: value } as unknown as HealthEvent);
    emitHealth({ event: value } as unknown as HealthEvent);
    emitHealth({ event: "stage", stage: value, durationMs: 12, outcome: "error" } as unknown as HealthEvent);
  }
  emitHealth({ event: "stage", stage: "assessment", durationMs: Infinity, outcome: "ok" });
  expect(events()).toHaveLength(0);
  emitHealth({ event: "replay" });
  expect(events()).toEqual([{ component: "thinkstep.tutor", schema: 1, event: "replay" }]);
});

it("measures complete stage success/failure and request status without inspecting payloads", async () => {
  const clock = vi.spyOn(performance, "now");
  clock.mockReturnValueOnce(10).mockReturnValueOnce(35);
  expect(await observeStage("assessment", async () => "private")).toBe("private");
  clock.mockReturnValueOnce(40).mockReturnValueOnce(52);
  const error = new Error("credential learner text");
  await expect(observeStage("guidance", async () => { throw error; })).rejects.toBe(error);
  await observeRequest("submit", async () => Response.json({ capability: "private" }, { status: 503 }));
  expect(events()).toEqual([
    expect.objectContaining({ event: "stage", stage: "assessment", durationMs: 25, outcome: "ok" }),
    expect.objectContaining({ event: "stage", stage: "guidance", durationMs: 12, outcome: "error" }),
    expect.objectContaining({ event: "request", operation: "submit", status: 503 }),
  ]);
  expect(JSON.stringify(events())).not.toMatch(/private|credential|learner/);
});

it("logging failure cannot change success, replay or errors", async () => {
  const original = console.info;
  const value = Response.json({ ok: true });
  const error = Error("failure");
  let response: Response | undefined;
  let guidance: string | undefined;
  let caught: unknown;
  try {
    console.info = () => { throw Error("logging unavailable"); };
    emitHealth({ event: "replay" });
    response = await observeRequest("start", async () => value);
    guidance = await observeStage("guidance", async () => "safe");
    try { await observeStage("assessment", async () => { throw error; }); }
    catch (received) { caught = received; }
  } finally { console.info = original; }
  expect(response).toBe(value);
  expect(guidance).toBe("safe");
  expect(caught).toBe(error);
});

it.each([429, 503] as const)("records admission denial %s without invoking a provider", async status => {
  const generate = vi.fn();
  const repo = {} as Parameters<typeof tutoringOrchestration>[0];
  const admission = {
    start: vi.fn(async () => ({ allowed: false as const, status, code: status === 429 ? "rate_limited" as const : "admission_unavailable" as const,
      retryAfter: 1, retryable: true as const, attemptConsumed: false as const })),
    submit: vi.fn(), providerCall: vi.fn(),
  };
  const service = tutoringOrchestration(repo, admission, generate, "8", "thinkstep-policy-v2");
  await expect(service.start(null)).rejects.toMatchObject({ status });
  expect(events()).toContainEqual(expect.objectContaining({ event: "quota_denial", scope: "start", status }));
  expect(generate).not.toHaveBeenCalled();
});

it("instruments the real API boundary for validation, service failures and success without body/header logging", async () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("THINKSTEP_ADMISSION_PROXY", "vercel-direct");
  const start = vi.fn().mockResolvedValueOnce({ sessionId: randomUUID(), capability: "private capability", version: 0 })
    .mockRejectedValueOnce(new OrchestrationError("configuration", 503, 1));
  const api = tutorApi(() => ({ start } as unknown as ReturnType<typeof tutoringOrchestration>));
  const request = (body: unknown) => new Request("https://synthetic.example/api/tutor/start", {
    method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.1",
      authorization: "Bearer private", "x-private": "encrypted payload" }, body: JSON.stringify(body),
  });
  expect((await api.start(request({ apiVersion: 2 }))).status).toBe(200);
  expect((await api.start(request({ apiVersion: 2 }))).status).toBe(503);
  expect((await api.start(request({ learner: "private learner text" }))).status).toBe(400);
  expect(events().map(e => e.status)).toEqual([200, 503, 400]);
  expect(JSON.stringify(events())).not.toMatch(/private|encrypted|192\.0\.2/);
});

it("rejects private or unbounded admission diagnostic metadata", () => {
  const valid = { event: "admission_error", stage: "start", reason: "timeout", durationMs: 1000 } as const;
  for (const extra of [
    { response: "private response" }, { error: "credential capability" }, { stage: "private key" },
    { reason: "private error" }, { durationMs: -1 }, { durationMs: Infinity }, { durationMs: 86400001 },
  ]) emitHealth({ ...valid, ...extra } as unknown as HealthEvent);
  expect(events()).toEqual([]);
  emitHealth(valid);
  expect(events()).toEqual([{ component: "thinkstep.tutor", schema: 1, ...valid }]);
});
