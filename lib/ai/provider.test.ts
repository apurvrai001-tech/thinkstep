import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ generate: vi.fn(), options: vi.fn() }));
vi.mock("@google/genai", () => ({ GoogleGenAI: class {
  constructor(options: unknown) { mock.options(options); }
  models = { generateContent: mock.generate };
} }));
import { generateJson, PROVIDER_TIMEOUT_MS } from "./provider";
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
  it("normalizes network errors", async () => {
    mock.generate.mockRejectedValue(new Error("socket detail"));
    await expect(generateJson(request)).rejects.toMatchObject({ code: "unavailable" });
  });
  it("aborts a hanging request within the configured deadline", async () => {
    vi.useFakeTimers(); mock.generate.mockImplementation(() => new Promise(() => {}));
    const result = generateJson(request).catch(error => error);
    await vi.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS);
    expect(await result).toMatchObject({ code: "timeout" });
    expect(mock.generate.mock.calls[0][0].config.abortSignal.aborted).toBe(true);
  });
});
