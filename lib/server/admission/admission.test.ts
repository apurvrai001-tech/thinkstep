import { freshRedisPrefix } from "../fresh-staging.mjs";
import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RedisEval } from "./atomic";
import { pacificWindow, type VerifiedQuota } from "./budget";
import { admissionErrorResponse, connectAdmission, createAdmission, upstashClient } from "./index";
import { clientFromTrustedPeer, clientFromVercel } from "./keys";

const quota: VerifiedQuota = {
  source: "ai-studio", tier: "free", verifiedAt: "2026-01-01T00:00:00Z",
  projectId: "synthetic-project", model: "synthetic-model", limits: { rpm: 10, inputTpm: 100, rpd: 20 },
};
const call = { projectId: quota.projectId, model: quota.model, inputTokens: 12 };
const key = randomBytes(32);
const peer = clientFromTrustedPeer("192.0.2.1");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("admission configuration and identity", () => {
  it("disables every admission operation if quotas or key configuration are missing", async () => {
    const evalRedis = vi.fn(async () => [1, 0]);
    const services = [
      createAdmission(evalRedis, undefined, key),
      createAdmission(evalRedis, { ...quota, verifiedAt: "9999-01-01T00:00:00Z" }, key),
      createAdmission(evalRedis, quota, undefined),
      createAdmission(undefined, quota, key),
    ];
    for (const service of services) {
      for (const result of await Promise.all([
        service.start(peer), service.submit(peer, randomUUID()), service.validateCredential(peer, call), service.providerCall(call),
      ])) {
        expect(result).toMatchObject({ allowed: false, status: 503, attemptConsumed: false });
      }
    }
    vi.stubEnv("THINKSTEP_GEMINI_QUOTAS", "");
    const unconfigured = connectAdmission();
    await expect(unconfigured.providerCall(call)).resolves.toMatchObject({ status: 503 });
    expect(evalRedis).not.toHaveBeenCalled();
  });

  it("trusts a single Vercel-supplied address only on explicitly configured direct ingress", () => {
    const request = new Request("https://thinkstep.example", { headers: { "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.99" } });
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("THINKSTEP_ADMISSION_PROXY", "");
    expect(clientFromVercel(request)).toBeNull();
    vi.stubEnv("THINKSTEP_ADMISSION_PROXY", "vercel-direct");
    expect(clientFromVercel(request)).toBe(peer);
    expect(clientFromVercel(new Request(request.url, { headers: { "x-forwarded-for": "192.0.2.1, 192.0.2.2" } }))).toBeNull();
    vi.stubEnv("VERCEL", "");
    expect(clientFromVercel(request)).toBeNull();
  });

  it("normalizes IPv4-mapped addresses and groups IPv6 in /64 buckets", () => {
    expect(clientFromTrustedPeer("::ffff:192.0.2.1")).toBe(peer);
    expect(clientFromTrustedPeer("2001:0DB8:0000:0001:0000:0000:0000:0001")).toBe(clientFromTrustedPeer("2001:db8:0:1::f"));
    expect(clientFromTrustedPeer("2001:db8:0:2::1")).not.toBe(clientFromTrustedPeer("2001:db8:0:1::f"));
    expect(clientFromTrustedPeer("fe80::2%lo0")).toBeNull();
    expect(clientFromTrustedPeer("192.0.2.1:5")).toBeNull();
  });

  it("keeps raw identifiers out of Redis keys and applies verified model and shared project limits", async () => {
    const evalRedis = vi.fn<RedisEval>().mockResolvedValue([1, 0]);
    const service = createAdmission(evalRedis, { ...quota, sharedProjectLimits: quota.limits }, key);
    const sid = randomUUID();
    await expect(service.submit(peer, sid)).resolves.toEqual({ allowed: true });
    await expect(service.validateCredential(peer, call)).resolves.toEqual({ allowed: true });
    const [keys, windows] = evalRedis.mock.calls[1];
    expect(keys).toHaveLength(7);
    expect(new Set(keys).size).toBe(7);
    expect(windows).toMatchObject([
      { limit: 5, units: 1 }, { limit: 8, units: 1 }, { limit: 80, units: 12 }, { limit: 16, units: 1 },
      { limit: 8, units: 1 }, { limit: 80, units: 12 }, { limit: 16, units: 1 },
    ]);
    const serialized = JSON.stringify(evalRedis.mock.calls);
    for (const identifier of [sid, "192.0.2.1", quota.projectId, quota.model]) expect(serialized).not.toContain(identifier);
    await expect(service.providerCall({ ...call, projectId: "unmapped" })).resolves.toMatchObject({ status: 503 });
    await expect(service.providerCall({ ...call, inputTokens: 0 })).resolves.toMatchObject({ status: 503 });
    expect(evalRedis).toHaveBeenCalledTimes(2);
  });

  it("uses Pacific midnight across both daylight saving transitions", () => {
    const spring = pacificWindow(Date.parse("2026-03-08T16:00:00Z"));
    const fall = pacificWindow(Date.parse("2026-11-01T16:00:00Z"));
    expect(spring.map(ms => new Date(ms).toISOString())).toEqual(["2026-03-08T08:00:00.000Z", "2026-03-09T07:00:00.000Z"]);
    expect(fall.map(ms => new Date(ms).toISOString())).toEqual(["2026-11-01T07:00:00.000Z", "2026-11-02T08:00:00.000Z"]);
  });
});

describe("admission failure semantics", () => {
  it("returns 429 with Retry-After and no attempt consumed for intentional rejection", async () => {
    const result = await createAdmission(async () => [0, 1001], quota, key).start(peer);
    if (result.allowed) throw new Error("Expected a rejection");
    const response = admissionErrorResponse(result);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("2");
    expect(await response.json()).toMatchObject({ error: { code: "rate_limited", retryable: true, attemptConsumed: false } });
  });

  it("returns redacted 503 for infrastructure errors or malformed Redis responses", async () => {
    for (const reply of [Error("private test endpoint"), [1, 7], [0, 0], [-1, 0], ["1", 0]]) {
      const result = await createAdmission(async () => {
        if (reply instanceof Error) throw reply;
        return reply;
      }, quota, key).start(peer);
      if (result.allowed) throw new Error("Expected an infrastructure failure");
      const response = admissionErrorResponse(result);
      expect(response.status).toBe(503);
      const body = await response.text();
      expect(JSON.parse(body)).toMatchObject({ error: { code: "admission_unavailable", attemptConsumed: false } });
      expect(body).not.toContain("private test endpoint");
    }
  });

  it("fails closed after a committed start loses its SDK acknowledgement without retrying or refunding", async () => {
    let acceptanceStarts = 0;
    let committedClientStarts = 0;
    const acceptance = vi.fn(async () => {
      acceptanceStarts += 1;
      return { allowed: true } as const;
    });
    const fetch = vi.fn((_input: unknown, init: RequestInit) => {
      // Redis has executed the one-key fixed-window write, but the client
      // never receives the success response before its deadline.
      committedClientStarts += 1;
      return new Promise<Response>((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
      });
    });
    vi.stubGlobal("fetch", fetch);
    vi.useRealTimers();
    const redis = upstashClient("https://synthetic.upstash.io", "synthetic", 25)!;
    const service = createAdmission((keys, windows) => redis.eval("synthetic admission script", keys,
      [JSON.stringify(windows)]), quota, key, undefined, undefined, acceptance);

    await expect(service.start(peer)).resolves.toMatchObject({ allowed: false, status: 503,
      code: "admission_unavailable", attemptConsumed: false });
    expect(acceptanceStarts).toBe(1);
    expect(committedClientStarts).toBe(1);
    expect(acceptance).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
  });

  it("aborts an official SDK request and never automatically retries a state-changing check", async () => {
    const fetch = vi.fn((_input: unknown, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(new Error("private transport failure")), { once: true });
    }));
    vi.stubGlobal("fetch", fetch);
    vi.useRealTimers();
    const redis = upstashClient("https://synthetic.upstash.io", "synthetic", 25);
    const result = await createAdmission(async () => redis?.eval("return {1,0}", [], []), quota, key).start(peer);
    expect(result).toMatchObject({ allowed: false, status: 503, attemptConsumed: false });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
  });
});

it("admits the approved staging namespace while retaining quota rejection and unknown-prefix denial", async () => {
  const evaluate = vi.fn<RedisEval>().mockResolvedValue([1, 0]);
  const service = createAdmission(evaluate, quota, key, freshRedisPrefix, { reserve: async () => ({ allowed: true }) });
  await expect(service.start(peer)).resolves.toEqual({ allowed: true });
  await expect(service.providerCall(call)).resolves.toEqual({ allowed: true });
  const [keys, windows] = evaluate.mock.calls[1];
  expect(keys).toHaveLength(3);
  expect(keys.every(value => value.startsWith(freshRedisPrefix + ":"))).toBe(true);
  expect(windows).toMatchObject([{ limit: 8 }, { limit: 80 }, { limit: 16 }]);
  evaluate.mockResolvedValue([0, 5000]);
  await expect(service.providerCall(call)).resolves.toMatchObject({ allowed: false, status: 429 });
  const denied = vi.fn<RedisEval>().mockResolvedValue([1, 0]);
  await expect(createAdmission(denied, quota, key, freshRedisPrefix + "-other").providerCall(call))
    .resolves.toMatchObject({ allowed: false, status: 503 });
  expect(denied).not.toHaveBeenCalled();
});

it("fresh staging rejects missing project reconciliation even when the confirmation flag is set", async () => {
  vi.stubEnv("THINKSTEP_FRESH_QUOTA_CONFIRMED", "1");
  const evaluate = vi.fn<RedisEval>().mockResolvedValue([1, 0]);
  const service = createAdmission(evaluate, quota, key, freshRedisPrefix);
  for (const result of await Promise.all([
    service.start(peer), service.submit(peer, randomUUID()),
    service.providerCall(call), service.validateCredential(peer, call),
  ])) expect(result).toMatchObject({ allowed: false, status: 503 });
  expect(evaluate).not.toHaveBeenCalled();
});

it("unknown usage, reporting-lag allowance, shared reservations or missing global counters fail closed", async () => {
  for (const reason of ["unknown usage", "reporting lag", "unbounded shared consumer", "fresh ledger"]) {
    const evaluate = vi.fn<RedisEval>().mockResolvedValue([1, 0]);
    const reserve = vi.fn(async () => { throw new Error(reason); });
    const service = createAdmission(evaluate, quota, key, freshRedisPrefix, { reserve });
    await expect(service.providerCall(call)).resolves.toMatchObject({ allowed: false, status: 503 });
    expect(reserve).toHaveBeenCalledOnce();
    expect(evaluate).not.toHaveBeenCalled();
  }
});

it("project reservations precede local admission and retain fresh-staging ceilings", async () => {
  const sequence: string[] = [];
  const evaluate = vi.fn<RedisEval>(async () => { sequence.push("local"); return [1, 0]; });
  const reserve = vi.fn(async () => { sequence.push("project"); return { allowed: true } as const; });
  const higher = { ...quota, limits: { rpm: 1000, inputTpm: 1000000, rpd: 10000 } };
  const service = createAdmission(evaluate, higher, key, freshRedisPrefix, { reserve });
  await expect(service.providerCall(call)).resolves.toEqual({ allowed: true });
  expect(sequence).toEqual(["project", "local"]);
  expect(evaluate.mock.calls[0][1]).toMatchObject([{ limit: 12 }, { limit: 200000 }, { limit: 400 }]);
  const lower = createAdmission(evaluate, quota, key, freshRedisPrefix, { reserve });
  await expect(lower.providerCall(call)).resolves.toEqual({ allowed: true });
  expect(evaluate.mock.calls[1][1]).toMatchObject([{ limit: 8 }, { limit: 80 }, { limit: 16 }]);
});
