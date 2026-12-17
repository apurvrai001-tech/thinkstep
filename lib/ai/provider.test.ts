import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ generate: vi.fn(), options: vi.fn() }));
vi.mock("@google/genai", () => ({ GoogleGenAI: class {
  constructor(options: unknown) { mock.options(options); }
  models = { generateContent: mock.generate };
} }));
import { generateJson, PROVIDER_TIMEOUT_MS } from "./provider";
import { assess } from "./assess";
import { createRun } from "../tutoring/policy";
const request = { system: "trusted", data: { untrusted: "learner" }, schema: { type: "object" }, maxOutputTokens: 400 };
beforeEach(() => { vi.stubEnv("GEMINI_API_KEY", "test-only-key"); vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash-lite"); vi.clearAllMocks(); });
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
describe("Gemini SDK adapter (mocked)", () => {
  it("uses structured JSON, explicit credential, timeout and one attempt", async () => {
    mock.generate.mockResolvedValue({ text: '{"ok":true}' });
    expect(await generateJson(request)).toEqual({ ok: true });
    expect(mock.options).toHaveBeenCalledWith({ apiKey: "test-only-key", vertexai: false,
      httpOptions: { timeout: PROVIDER_TIMEOUT_MS, retryOptions: { attempts: 1 } } });
    expect(mock.generate).toHaveBeenCalledWith(expect.objectContaining({ model: "gemini-2.5-flash-lite",
      config: expect.objectContaining({ responseMimeType: "application/json", responseJsonSchema: request.schema, systemInstruction: "trusted" }) }));
    expect(JSON.stringify(mock.generate.mock.calls)).not.toContain("test-only-key");
  });
  it("converts Zod literal discriminators to supported enum schemas", async () => {
    mock.generate.mockResolvedValue({ text: '{}' });
    await generateJson({ ...request, schema: { $schema: "test", type: "object", properties: {
      outcome: { type: "string", const: "correct" }, options: { anyOf: [{ const: "a" }, { const: "b" }] },
    } } });
    expect(mock.generate.mock.calls[0][0].config.responseJsonSchema).toEqual({ type: "object", properties: {
      outcome: { type: "string", enum: ["correct"] }, options: { anyOf: [{ enum: ["a"] }, { enum: ["b"] }] },
    } });
  });
  it("reports only provider token counts even when generated JSON is invalid", async () => {
    const usage = vi.fn();
    mock.generate.mockResolvedValue({ text: "invalid JSON", usageMetadata: {
      promptTokenCount: 31, candidatesTokenCount: 7, totalTokenCount: 39, privateDetail: "never observe this",
    } });
    await expect(generateJson(request, undefined, undefined, usage)).rejects.toMatchObject({ code: "invalid_output" });
    expect(usage).toHaveBeenCalledExactlyOnceWith({ promptTokens: 31, outputTokens: 7, totalTokens: 39 });
  });
  it("distinguishes missing usage on a returned response from a rejected dispatch", async () => {
    const observeUsage = vi.fn();
    mock.generate.mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce({ text: '{"ok":true}' });
    await expect(generateJson(request, undefined, undefined, observeUsage)).rejects.toMatchObject({ httpStatus: 503 });
    expect(mock.generate).toHaveBeenCalledTimes(1);
    await expect(generateJson(request, undefined, undefined, observeUsage)).resolves.toEqual({ ok: true });
    expect(observeUsage).not.toHaveBeenCalled();
  });
  it("missing credential fails without a request", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(generateJson(request)).rejects.toMatchObject({ code: "configuration" });
    expect(mock.generate).not.toHaveBeenCalled();
  });
  it.each(["not JSON", "", "x".repeat(12_001)])("rejects malformed or oversized output %#", async text => {
    mock.generate.mockResolvedValue({ text });
    await expect(generateJson(request)).rejects.toMatchObject({ code: "invalid_output" });
  });
  it.each([[429, "quota"], [403, "configuration"], [500, "unavailable"]])("sanitizes status %i", async (status, code) => {
    mock.generate.mockRejectedValue({ status, message: "secret provider detail" });
    await expect(generateJson(request)).rejects.toMatchObject({ code, message: code });
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });
  it("normalizes network errors with only an allowlisted transport code", async () => {
    mock.generate.mockRejectedValue(Object.assign(new Error("secret transport details"),
      { cause: { code: "ECONNRESET", privateData: "never log" } }));
    await expect(generateJson(request)).rejects.toMatchObject({ code: "unavailable", reason: "transport",
      transportCode: "ECONNRESET", httpStatus: undefined, message: "unavailable" });
  });
  it("records a bounded HTTP status without exposing the provider response", async () => {
    mock.generate.mockRejectedValue({ status: 400, message: "private prompt and key" });
    await expect(generateJson(request)).rejects.toMatchObject({ code: "unavailable", reason: "http_status",
      httpStatus: 400, message: "unavailable" });
    mock.generate.mockRejectedValueOnce({ status: 504, message: "private body" });
    await expect(generateJson(request)).rejects.toMatchObject({ code: "unavailable", reason: "http_status",
      httpStatus: 504 });
  });
  it("distinguishes SDK timeout from local deadline", async () => {
    mock.generate.mockRejectedValue(Object.assign(new Error("private timeout"), { name: "TimeoutError" }));
    await expect(generateJson(request)).rejects.toMatchObject({ code: "timeout", reason: "sdk_timeout" });
  });
  it("classifies response and assessment validation without raw text", async () => {
    mock.generate.mockResolvedValue({ text: "not JSON" });
    await expect(generateJson(request)).rejects.toMatchObject({ code: "invalid_output", reason: "json_parse" });
    await expect(assess(createRun(), "learner answer", undefined, async () => ({ assessment: {
      outcome: "incorrect", uncertainty: "none", evidence: [], gaps: [{ kind: "boundary_update", step: 1, evidenceIndices: [0] }],
    } }))).rejects.toMatchObject({ code: "invalid_output", reason: "assessment_schema" });
    await expect(assess(createRun(), "learner answer", undefined, async () => ({ assessment: {
      outcome: "correct", evidence: [{ quote: "invented detail" }],
    } }))).rejects.toMatchObject({ code: "invalid_output", reason: "assessment_evidence" });
  });
  it("aborts a hanging request within the configured deadline", async () => {
    vi.useFakeTimers(); mock.generate.mockImplementation(() => new Promise(() => {}));
    const result = generateJson(request).catch(error => error);
    await vi.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS);
    expect(await result).toMatchObject({ code: "timeout", reason: "local_deadline" });
    expect(mock.generate.mock.calls[0][0].config.abortSignal.aborted).toBe(true);
  });
});
