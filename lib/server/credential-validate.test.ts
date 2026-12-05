import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../ai/provider", async importOriginal => ({
  ...await importOriginal<typeof import("../ai/provider")>(),
  generateJson: vi.fn(),
}));
import { generateJson, ProviderError } from "../ai/provider";
import { providerHeaders } from "../provider-headers";
import { requestCredential } from "./request-credential";
import { POST as validateRoute } from "../../app/api/gemini/validate/route";
import { POST as submitRoute } from "../../app/api/tutor/submit/route";
import { startRun } from "./tutor-service";

const generate = vi.mocked(generateJson);

function makeRequest(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("RUN_STATE_SECRET", "ab".repeat(32));
  vi.stubEnv("GEMINI_API_KEY", "server-default-gemini-key");
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("credential selection and headers", () => {
  it("builds memory-only headers for default and personal credential modes", () => {
    expect(providerHeaders("default", "should-not-send")).toEqual({ "x-nomi-provider": "default" });
    expect(providerHeaders("personal", "AIzaPersonalKey123456")).toEqual({
      "x-nomi-provider": "personal",
      "x-gemini-api-key": "AIzaPersonalKey123456",
    });
  });

  it("resolves default mode to undefined and personal mode to trimmed key", () => {
    const defReq = makeRequest("https://thinkstep.example/api/tutor/submit", {}, { "x-nomi-provider": "default" });
    expect(requestCredential(defReq)).toBeUndefined();

    const personalReq = makeRequest(
      "https://thinkstep.example/api/tutor/submit",
      {},
      { "x-nomi-provider": "personal", "x-gemini-api-key": "  AIzaPersonalKey123456  " },
    );
    expect(requestCredential(personalReq)).toBe("AIzaPersonalKey123456");
  });

  it("rejects mismatched mode/key combinations and non-HTTPS remote personal keys", () => {
    expect(() =>
      requestCredential(
        makeRequest("https://thinkstep.example/api/tutor/submit", {}, {
          "x-nomi-provider": "default",
          "x-gemini-api-key": "AIzaPersonalKey123456",
        }),
      ),
    ).toThrow("Check the selected Gemini credential.");

    expect(() =>
      requestCredential(
        makeRequest("http://thinkstep.example/api/tutor/submit", {}, {
          "x-nomi-provider": "personal",
          "x-gemini-api-key": "AIzaPersonalKey123456",
        }),
      ),
    ).toThrow("A secure connection is required for a personal key.");

    const localReq = makeRequest("http://localhost:3000/api/tutor/submit", {}, {
      "x-nomi-provider": "personal",
      "x-gemini-api-key": "AIzaPersonalKey123456",
    });
    expect(requestCredential(localReq)).toBe("AIzaPersonalKey123456");
  });
});

describe("POST /api/gemini/validate", () => {
  it("validates default server credentials without exposing the server key", async () => {
    generate.mockResolvedValueOnce({ ok: true });
    const response = await validateRoute(
      makeRequest("http://localhost:3000/api/gemini/validate", {}, providerHeaders("default")),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, mode: "default", reasonCode: null });
    expect(generate).toHaveBeenCalledWith(expect.any(Object), undefined);
  });

  it("reports not_configured when default server key is missing", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const response = await validateRoute(
      makeRequest("http://localhost:3000/api/gemini/validate", {}, providerHeaders("default")),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, mode: "default", reasonCode: "not_configured" });
    expect(generate).not.toHaveBeenCalled();
  });

  it("validates personal credentials independently and never falls back to default key on failure", async () => {
    generate.mockRejectedValueOnce(new ProviderError("invalid_key"));
    const response = await validateRoute(
      makeRequest(
        "https://thinkstep.example/api/gemini/validate",
        {},
        providerHeaders("personal", "AIzaBadPersonalKey123456"),
      ),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, mode: "personal", reasonCode: "invalid_key" });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith(expect.any(Object), "AIzaBadPersonalKey123456");
  });

  it("distinguishes quota exhaustion", async () => {
    generate.mockRejectedValueOnce(new ProviderError("quota"));
    const response = await validateRoute(
      makeRequest("http://localhost:3000/api/gemini/validate", {}, providerHeaders("default")),
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ ok: false, mode: "default", reasonCode: "quota" });
  });

  it("passes personal key to /api/tutor/submit without falling back on invalid_key", async () => {
    generate.mockRejectedValueOnce(new ProviderError("invalid_key"));
    const start = startRun();
    const response = await submitRoute(
      makeRequest(
        "http://localhost:3000/api/tutor/submit",
        { token: start.token, submission: { kind: "message", text: "mid 4 is 23" } },
        providerHeaders("personal", "AIzaBadPersonalKey123456"),
      ),
    );
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error).toMatchObject({ code: "invalid_key", attemptConsumed: false });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0][1]).toBe("AIzaBadPersonalKey123456");
  });
});
