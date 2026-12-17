import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { createRun, evaluateTransition } from "../../tutoring/policy";
import { runtimeCrypto, solutionCrypto } from "./crypto";
import { projectTurn } from "./projection";
import { connectTutorRepository, tutorRepository } from "./repository";
import { restrictedPool, type GuardedTransaction } from "./transport";

const responseKeys = { active: "response1", keys: { response1: randomBytes(32), response2: randomBytes(32) } };
const macKeys = { active: "mac1", keys: { mac1: randomBytes(32), mac2: randomBytes(32) } };
const solutionKeys = { active: "solution1", keys: { solution1: randomBytes(32), solution2: randomBytes(32) } };
const turn = () => ({ sessionId: randomUUID(), requestId: randomUUID(), expectedVersion: 0 });
const submission = { kind: "message", text: "The middle index is uncertain." } as const;

describe("PostgreSQL private envelopes and capability proofs", () => {
  it("authenticates the full response context and reads old envelopes after active-key rotation", () => {
    const first = runtimeCrypto(responseKeys, macKeys);
    const rotated = runtimeCrypto({ ...responseKeys, active: "response2" }, macKeys);
    const identity = turn();
    const payload = { guidance: "Which boundary changes?" };
    const envelope = first.sealResponse(identity, payload);
    expect(rotated.openResponse(identity, envelope)).toEqual(payload);
    expect(rotated.sealResponse(identity, payload).keyVersion).toBe("response2");
    expect(first.sealResponse(identity, payload).nonce).not.toEqual(envelope.nonce);
    for (const changed of [{ ...identity, sessionId: randomUUID() },
      { ...identity, requestId: randomUUID() }, { ...identity, expectedVersion: 1 }]) {
      expect(() => rotated.openResponse(changed, envelope)).toThrow("crypto");
    }
    for (const changed of [
      { ...envelope, keyVersion: "response2" },
      { ...envelope, nonce: randomBytes(12) },
      { ...envelope, ciphertext: randomBytes(envelope.ciphertext.length) },
    ]) expect(() => rotated.openResponse(identity, changed)).toThrow("crypto");
  });

  it("pins the MAC version per capability and binds exact text, request identity and version", () => {
    const first = runtimeCrypto(responseKeys, macKeys);
    const rotated = runtimeCrypto(responseKeys, { ...macKeys, active: "mac2" });
    const capability = first.newCapability();
    const proof = rotated.capabilityProof(capability)!;
    const identity = turn();
    const mac = first.requestMac("mac1", identity, submission);
    expect(rotated.requestMac(proof.macVersion, identity, submission)).toEqual(mac);
    expect(rotated.capabilityProof(rotated.newCapability())?.macVersion).toBe("mac2");
    expect(rotated.capabilityProof(capability.replace(".mac1.", ".mac2."))?.digest).not.toEqual(proof.digest);
    expect(rotated.capabilityProof("v1.mac1." + "a".repeat(43))).toBeNull();
    expect(rotated.requestMac("mac1", identity, { ...submission, text: submission.text + " " })).not.toEqual(mac);
    expect(rotated.requestMac("mac1", { ...identity, expectedVersion: 1 }, submission)).not.toEqual(mac);
    expect(rotated.requestMac("mac1", { ...identity, requestId: randomUUID() }, submission)).not.toEqual(mac);
    expect(rotated.requestMac("mac1", identity, { kind: "show_solution" })).not.toEqual(mac);
    expect(() => runtimeCrypto(responseKeys, { active: "mac1", keys: { mac1: responseKeys.keys.response1 } }))
      .toThrow("configuration");
  });

  it("authenticates the exercise content and interoperates with the checked-in solution verifier", async () => {
    const publisher = solutionCrypto(solutionKeys);
    const reader = solutionCrypto({ ...solutionKeys, active: "solution2" });
    const exercise = { exerciseId: "9007199254740993", values: [1, 2, 2, 4], target: 2 };
    const solution = publisher.seal(exercise);
    expect(reader.open(exercise, solution, solution.validatedDigest)).toEqual({
      trace: [{ low: 0, high: 3, mid: 1, value: 2, decision: "found" }], index: 1, inspectedElements: 1,
    });
    expect(reader.seal(exercise).keyVersion).toBe("solution2");
    const verifierPath = fileURLToPath(new URL("../../../work/schema-first/postgres/task11/solution-attestation.mjs", import.meta.url));
    const { verifySolutionEnvelope } = await import(verifierPath);
    expect(verifySolutionEnvelope({ ...exercise, ...solution, key: solutionKeys.keys.solution1 })).toEqual(solution.validatedDigest);
    expect(() => reader.open({ ...exercise, exerciseId: "2" }, solution, solution.validatedDigest)).toThrow("crypto");
    expect(() => reader.open({ ...exercise, values: [0, 2, 2, 4] }, solution, solution.validatedDigest)).toThrow("crypto");
    expect(() => reader.open(exercise, solution, randomBytes(32))).toThrow("crypto");
    expect(() => reader.seal({ ...exercise, target: 3 })).toThrow("invalid_input");
    expect(() => reader.seal({ ...exercise, exerciseId: "bad" })).toThrow("invalid_input");
  });
});

describe("repository trust boundaries", () => {
  it("rejects a change to the deterministic disclosure decision and excludes bearer tokens", () => {
    const transition = evaluateTransition(createRun(), { kind: "message", text: "" });
    const guidance = { response: transition.response, guidance: "Return to the exercise.", source: "rule_based", fallback: false } as const;
    const projection = projectTurn(transition, guidance, 0);
    expect(projection).not.toHaveProperty("token");
    expect(projection.response.workedSolutionAuthorized).toBe(false);
    expect(() => projectTurn(transition, { ...guidance, response: { ...guidance.response, workedSolutionAuthorized: true } }, 0))
      .toThrow("invalid_input");
    expect(() => projectTurn(transition, { ...guidance, response: { ...guidance.response, action: { kind: "clarify" } } }, 0))
      .toThrow("invalid_input");
  });

  it("uses only the restricted pool and keeps URL parameters from changing TLS", async () => {
    const pooled = "postgres://thinkstep11_runtime_login:fixture@ep-fixture-pooler.example.neon.tech/db?sslmode=disable";
    const pool = restrictedPool(pooled, "thinkstep11_runtime_login");
    expect(pool.options).toMatchObject({ ssl: { rejectUnauthorized: true }, user: "thinkstep11_runtime_login", max: 3 });
    await pool.end();
    expect(() => restrictedPool(pooled.replace("-pooler.", "."), "thinkstep11_runtime_login")).toThrow("configuration");
    expect(() => restrictedPool(pooled.replace("runtime_login", "owner"), "thinkstep11_runtime_login")).toThrow("configuration");
    expect(() => restrictedPool(pooled, "thinkstep11_retention_login")).toThrow("configuration");
    vi.stubEnv("THINKSTEP_RUNTIME_DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL", pooled);
    try { expect(() => connectTutorRepository(responseKeys, macKeys)).toThrow("configuration"); }
    finally { vi.unstubAllEnvs(); }
  });

  it("rejects malformed input or DB outcomes without exposing their values", async () => {
    const sensitive = "synthetic-private-value";
    let dbCalls = 0;
    const run: GuardedTransaction = async (_sql, _values, parse) => {
      dbCalls += 1;
      return parse({ status: "unexpected", sensitive });
    };
    const repository = tutorRepository(run, responseKeys, macKeys);
    await expect(repository.reserve({ ...turn(), capability: sensitive, submission })).resolves.toEqual({ status: "expired" });
    const cap = runtimeCrypto(responseKeys, macKeys).newCapability();
    await expect(repository.reserve({ ...turn(), expectedVersion: 3, capability: cap, submission })).rejects.toThrow("invalid_input");
    await expect(repository.reserve({ ...turn(), capability: cap, submission })).rejects.toThrow(/^invalid_result$/);
    expect(dbCalls).toBe(1);
  });
});
