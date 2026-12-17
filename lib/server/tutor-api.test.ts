import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as start } from "../../app/api/tutor/start/route";
import { POST as submit } from "../../app/api/tutor/submit/route";
import { getTutorOrchestration } from "./tutor-api-config";

vi.mock("./tutor-api-config", { spy: true });
const config = vi.mocked(getTutorOrchestration);
const startRun = vi.fn();
const submitTurn = vi.fn();
const close = vi.fn();
const sessionId = randomUUID();
const capability = "v1.synthetic." + "a".repeat(43);
const body = {
  apiVersion: 2, sessionId, idempotencyKey: randomUUID(), expectedVersion: 0,
  submission: { kind: "message", text: "An attempt." },
};
const req = (data: unknown, headers: Record<string, string> = {}, path = "start") =>
  new Request("https://thinkstep.example/api/tutor/" + path, {
    method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.1", ...headers },
    body: JSON.stringify(data),
  });

beforeEach(() => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("THINKSTEP_ADMISSION_PROXY", "vercel-direct");
  config.mockReset().mockReturnValue({ start: startRun, submit: submitTurn, close });
  startRun.mockReset().mockResolvedValue({ sessionId, capability, version: 0 });
  submitTurn.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("Tutor API v2 route boundaries", () => {
  it("returns a fresh public exercise and bearer credential with no caching or solved trace", async () => {
    const result = await start(req({ apiVersion: 2 }));
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(result.headers.get("x-content-type-options")).toBe("nosniff");
    const payload = await result.json();
    expect(payload).toMatchObject({ apiVersion: 2, version: 0, sessionId, capability,
      exercise: { target: 31 }, response: { status: "active", remainingSubmissions: 3, remainingHints: 2,
        workedSolutionAuthorized: false } });
    expect(JSON.stringify(payload)).not.toMatch(/"trace"|"token"|"turns"|inspectedElements/);
    expect(startRun).toHaveBeenCalledWith("192.0.2.1");
  });

  it.each([
    {}, { apiVersion: 1 }, { apiVersion: 2, exerciseVersionId: "123" },
  ])("rejects an unsupported start payload before configuration %#", async data => {
    expect((await start(req(data))).status).toBe(400);
    expect(config).not.toHaveBeenCalled();
  });

  it.each([
    { token: "old-run-token", submission: body.submission },
    { ...body, workedSolutionAuthorized: true },
    { ...body, capability },
    { ...body, expectedVersion: 3 },
    { ...body, idempotencyKey: "arbitrary" },
    { ...body, submission: { kind: "message", text: "x".repeat(3001) } },
    { ...body, priorSubmissions: Array(3).fill(body.submission) },
  ])("rejects untrusted client state and malformed v2 commands %#", async data => {
    expect((await submit(req(data, { Authorization: "Bearer " + capability }, "submit"))).status).toBe(400);
    expect(config).not.toHaveBeenCalled();
  });

  it.each(["", "Basic value", "Bearer first, Bearer second", "Bearer " + "a".repeat(128)])(
    "requires one bounded bearer credential", async auth => {
      const response = await submit(req(body, { Authorization: auth }, "submit"));
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe("Bearer");
      expect(config).not.toHaveBeenCalled();
    });

  it.each([
    [{ origin: "https://other.example" }, 403],
    [{ "sec-fetch-site": "cross-site" }, 403],
    [{ "content-type": "text/plain" }, 415],
    [{ "content-length": "74000" }, 413],
    [{ "x-forwarded-for": "192.0.2.1, 192.0.2.2" }, 503],
    [{ "x-gemini-api-key": "synthetic" }, 400],
    [{ "x-nomi-gemini-key": "synthetic" }, 400],
    [{ "x-nomi-provider": "personal" }, 400],
  ] as [Record<string, string>, number][])("checks headers before opening the service %#", async (headers, status) => {
    expect((await start(req({ apiVersion: 2 }, headers))).status).toBe(status);
    expect((await submit(req(body, { Authorization: "Bearer " + capability, ...headers }, "submit"))).status).toBe(status);
    expect(config).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON and caps streamed data independently of content-length", async () => {
    const malformed = new Request("https://thinkstep.example", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: "{" });
    expect((await start(malformed)).status).toBe(400);
    expect((await start(req({ apiVersion: 2, data: "x".repeat(74_000) }))).status).toBe(413);
    expect(config).not.toHaveBeenCalled();
  });

  it("does not trust a forwarded address without explicitly configured direct ingress", async () => {
    vi.stubEnv("THINKSTEP_ADMISSION_PROXY", "");
    const response = await start(req({ apiVersion: 2 }));
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("1");
    expect(config).not.toHaveBeenCalled();
  });

  it("fails closed and redacts malformed server configuration", async () => {
    const { getTutorOrchestration: realConfig } = await vi.importActual<typeof import("./tutor-api-config")>("./tutor-api-config");
    config.mockImplementation(realConfig);
    vi.stubEnv("THINKSTEP_EXERCISE_VERSION_ID", "1");
    vi.stubEnv("THINKSTEP_RESPONSE_KEYS", "synthetic-private-invalid-json");
    const response = await start(req({ apiVersion: 2 }));
    expect(response.status).toBe(503);
    const payload = await response.json();
    expect(payload.error).toMatchObject({ code: "configuration", attemptConsumed: false });
    expect(JSON.stringify(payload)).not.toContain("synthetic-private");
  });
});
