import { createCipheriv, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRun, evaluateTransition } from "../tutoring/policy";
import { openRun, sealRun, RUN_TTL_MS } from "./run-token";
const secret = "ab".repeat(32);
beforeEach(() => vi.stubEnv("RUN_STATE_SECRET", secret));
afterEach(() => vi.unstubAllEnvs());
describe("authenticated encrypted runs", () => {
  it("round-trips private history while withholding readable learner content", () => {
    const run = evaluateTransition(createRun(), { kind: "message", text: "my private reasoning" },
      { outcome: "incorrect", uncertainty: "none", evidence: [], gaps: [] }).run;
    const token = sealRun(run, 1000);
    expect(openRun(token, 1001).run).toEqual(run);
    expect(token).not.toContain("private");
    expect(Buffer.from(token.split(".")[2], "base64url").toString()).not.toContain("reasoning");
    expect(sealRun(run, 1000)).not.toBe(token);
  });
  it.each([0, 1, 2, 3])("rejects tampering with token segment %i", segment => {
    const parts = sealRun(createRun(), 1000).split(".");
    parts[segment] = (parts[segment][0] === "A" ? "B" : "A") + parts[segment].slice(1);
    expect(() => openRun(parts.join("."), 1001)).toThrow("invalid_token");
  });
  it("rejects expired tokens and future issuance", () => {
    const token = sealRun(createRun(), 1000);
    expect(() => openRun(token, 1000 + RUN_TTL_MS)).toThrow("expired_token");
    expect(() => openRun(token, 999)).toThrow("invalid_token");
  });
  it.each(["", "v1.bad.bad.bad", "v2.a.b.c", "x".repeat(65_537)])("rejects malformed token %#", token => {
    expect(() => openRun(token)).toThrow("invalid_token");
  });
  it("rejects tokens under a different key", () => {
    const token = sealRun(createRun()); vi.stubEnv("RUN_STATE_SECRET", "cd".repeat(32));
    expect(() => openRun(token)).toThrow("invalid_token");
  });
  it("requires a 32-byte hex key", () => {
    vi.stubEnv("RUN_STATE_SECRET", "short");
    expect(() => sealRun(createRun())).toThrow("configuration");
  });
  it("validates structure after authentication, rather than trusting valid encryption alone", () => {
    const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", Buffer.from(secret, "hex"), iv);
    cipher.setAAD(Buffer.from("thinkstep-run-v1"));
    const body = Buffer.concat([cipher.update(JSON.stringify({ version: 1, issuedAt: 1000,
      expiresAt: 1000 + RUN_TTL_MS, turns: [], hintsUsed: -1 })), cipher.final()]);
    const token = ["v1", iv.toString("base64url"), body.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
    expect(() => openRun(token, 1001)).toThrow("invalid_token");
  });
  it("reconstructs completed state without embedding the reference solution", () => {
    const completed = evaluateTransition(createRun(), { kind: "show_solution" }).run;
    const token = sealRun(completed, 1000);
    expect(openRun(token, 1001).run).toEqual(completed);
  });
});
