import "server-only";
import { Redis } from "@upstash/redis";
import { z } from "zod";
import { admissionScript, type RedisEval, type Window } from "./atomic";
import { admissionLimit, callSchema, type GeminiCall, minuteMs, pacificWindow, type QuotaBudget,
  quotaSchema, tenMinutesMs, type VerifiedQuota } from "./budget";
import { admissionKey, type TrustedClient } from "./keys";

const productionPrefix = "thinkstep:admission:{v1}";
const configurationKeySchema = /^[0-9a-f]{64}$/i;
const sessionSchema = z.uuid().toLowerCase();
const resultSchema = z.tuple([z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  z.number().int().min(0).max(90_000_000)]);

type Rejection = {
  readonly allowed: false;
  readonly status: 429 | 503;
  readonly code: "rate_limited" | "admission_unavailable";
  readonly retryAfter: number;
  readonly retryable: true;
  readonly attemptConsumed: false;
};
export type AdmissionDecision = { readonly allowed: true } | Rejection;

function reject(status: 429 | 503, retryAfter: number): Rejection {
  return { allowed: false, status, retryAfter, code: status === 429 ? "rate_limited" : "admission_unavailable",
    retryable: true, attemptConsumed: false };
}
const unavailable = () => reject(503, 1);

export function admissionErrorResponse(decision: Rejection) {
  return Response.json({ error: { code: decision.code,
    message: decision.status === 429 ? "Too many requests. Try again later." : "The tutor is temporarily unavailable. Try again later.",
    retryable: decision.retryable, attemptConsumed: decision.attemptConsumed } },
  { status: decision.status, headers: { "Retry-After": String(decision.retryAfter), "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff" } });
}

type Check = { key: string; window: Window };
const fixed = (limit: number, window: number): Window => ({ kind: "fixed", limit, units: 1, window });
const rolling = (limit: number, window: number, units = 1): Window => ({
  kind: "rolling", limit, units, window, bucket: window === tenMinutesMs ? 10_000 : 5000,
});

// Fresh staging requires an authority that atomically reserves project-wide quota.
// Its implementation must include shared consumers, reporting lag and prior usage,
// and reject unknown baselines or missing ledgers. No authority is connected yet.
export interface ProjectQuotaAuthority {
  reserve(call: GeminiCall): Promise<AdmissionDecision>;
}

export function createAdmission(
  evaluate: RedisEval | undefined, rawQuota: VerifiedQuota | undefined, secret: Uint8Array | undefined,
  prefix = productionPrefix, projectQuota?: ProjectQuotaAuthority,
) {
  const quota = quotaSchema.safeParse(rawQuota);
  const configuration = quota.success && Date.parse(quota.data.verifiedAt) <= Date.now() &&
    secret instanceof Uint8Array && secret.length === 32 && evaluate &&
    (/^thinkstep:admission:\{(?:v1|task13a-[a-f0-9]{16})\}$/.test(prefix) ||
      prefix === freshRedisPrefix) &&
    (prefix !== freshRedisPrefix || projectQuota !== undefined)
    ? { quota: quota.data, key: Buffer.from(secret), evaluate } : undefined;

  async function check(checks: Check[]): Promise<AdmissionDecision> {
    if (!configuration) return unavailable();
    try {
      const reply = resultSchema.safeParse(await configuration.evaluate(checks.map(c => c.key), checks.map(c => c.window)));
      if (!reply.success) return unavailable();
      const [allowed, retryMs] = reply.data;
      if (allowed === 1 && retryMs === 0) return { allowed: true };
      if (allowed === 0 && retryMs > 0) return reject(429, Math.ceil(retryMs / 1000));
      return unavailable();
    } catch {
      return unavailable();
    }
  }

  function providerChecks(call: GeminiCall): Check[] | undefined {
    if (!configuration) return;
    const input = callSchema.safeParse(call);
    const { quota, key } = configuration;
    if (!input.success || input.data.projectId !== quota.projectId || input.data.model !== quota.model) return;
    const { inputTokens } = input.data;
    const [start, endAt] = pacificWindow(Date.now());
    function limits(scope: string[], budget: QuotaBudget) {
      const capped = prefix === freshRedisPrefix ? {
        rpm: Math.min(budget.rpm, 15), inputTpm: Math.min(budget.inputTpm, 250_000),
        rpd: Math.min(budget.rpd, 500),
      } : budget;
      return [
        { key: admissionKey(key, prefix, "gemini-rpm", ...scope), window: rolling(admissionLimit(capped.rpm), minuteMs) },
        { key: admissionKey(key, prefix, "gemini-tpm", ...scope),
          window: rolling(admissionLimit(capped.inputTpm), minuteMs, inputTokens) },
        { key: admissionKey(key, prefix, "gemini-rpd", ...scope),
          window: { kind: "daily", limit: admissionLimit(capped.rpd), units: 1, start, endAt } as const },
      ];
    }
    const checks = limits([quota.projectId, quota.model], quota.limits);
    if (quota.sharedProjectLimits) checks.push(...limits([quota.projectId], quota.sharedProjectLimits));
    return checks;
  }

  async function reserveProjectQuota(call: GeminiCall): Promise<AdmissionDecision> {
    if (prefix !== freshRedisPrefix) return { allowed: true };
    try {
      const result = await projectQuota?.reserve(call);
      if (result?.allowed === true) return { allowed: true };
      if (result?.allowed === false && (result.status === 429 || result.status === 503) &&
          Number.isInteger(result.retryAfter) && result.retryAfter > 0) return reject(result.status, result.retryAfter);
    } catch { /* Unknown authority outcome remains reserved and blocks dispatch. */ }
    return unavailable();
  }

  return {
    projectQuotaReady: prefix !== freshRedisPrefix || projectQuota !== undefined,
    async start(client: TrustedClient | null): Promise<AdmissionDecision> {
      if (!configuration || !client) return unavailable();
      return check([{ key: admissionKey(configuration.key, prefix, "start", client), window: fixed(3, tenMinutesMs) }]);
    },
    async validateCredential(client: TrustedClient | null, call: GeminiCall): Promise<AdmissionDecision> {
      const checks = providerChecks(call);
      if (!configuration || !client || !checks) return unavailable();
      const global = await reserveProjectQuota(call);
      if (!global.allowed) return global;
      return check([{ key: admissionKey(configuration.key, prefix, "credential", client), window: rolling(5, tenMinutesMs) },
        ...checks]);
    },
    async submit(client: TrustedClient | null, authenticatedSessionId: string): Promise<AdmissionDecision> {
      const session = sessionSchema.safeParse(authenticatedSessionId);
      if (!configuration || !client || !session.success) return unavailable();
      return check([
        { key: admissionKey(configuration.key, prefix, "submit-client", client), window: rolling(20, minuteMs) },
        { key: admissionKey(configuration.key, prefix, "submit-session", session.data), window: rolling(5, minuteMs) },
      ]);
    },
    async providerCall(call: GeminiCall): Promise<AdmissionDecision> {
      const checks = providerChecks(call);
      if (!checks) return unavailable();
      const global = await reserveProjectQuota(call);
      return global.allowed ? check(checks) : global;
    },
  };
}

export function upstashClient(url: string | undefined, token: string | undefined, timeoutMs = 1000) {
  try {
    const endpoint = new URL(url ?? "");
    if (endpoint.protocol !== "https:" || !/^[a-z0-9-]+\.upstash\.io$/.test(endpoint.hostname) ||
        endpoint.username || endpoint.password || endpoint.port || endpoint.pathname !== "/" ||
        endpoint.search || endpoint.hash || !token?.trim()) return;
    return new Redis({ url: endpoint.origin, token, retry: false, signal: () => AbortSignal.timeout(timeoutMs),
      enableAutoPipelining: false, enableTelemetry: false, readYourWrites: false });
  } catch {
    return;
  }
}

import { freshRedisPrefix, freshRedisUrl } from "../fresh-staging.mjs";

export function connectAdmission() {
  const fresh = process.env.THINKSTEP_FRESH_STAGING === "1";
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const parsedSecret = process.env.THINKSTEP_ADMISSION_HMAC_KEY;
  const secret = parsedSecret && configurationKeySchema.test(parsedSecret) ? Buffer.from(parsedSecret, "hex") : undefined;
  const client = upstashClient(fresh ? freshRedisUrl(url) : url, process.env.UPSTASH_REDIS_REST_TOKEN);
  let quota: VerifiedQuota | undefined;
  try { quota = JSON.parse(process.env.THINKSTEP_GEMINI_QUOTAS ?? "null") ?? undefined; } catch { /* Disabled. */ }
  return createAdmission(client ? (keys, windows) => client.eval(admissionScript, keys, [JSON.stringify(windows)]) : undefined,
    quota, secret, fresh ? freshRedisPrefix : productionPrefix);
}
