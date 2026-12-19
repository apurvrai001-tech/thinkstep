import "server-only";
import { acceptanceKey, createAcceptanceBudget, type AcceptanceBudget } from "./acceptance";
import { createProjectQuotaAuthority, projectQuotaConfigSchema } from "./project-quota";
import { Redis } from "@upstash/redis";
import { z } from "zod";
import { admissionScript, type RedisEval, type Window } from "./atomic";
import { admissionLimit, callSchema, type GeminiCall, minuteMs, pacificWindow, type QuotaBudget,
  quotaSchema, tenMinutesMs, type VerifiedQuota } from "./budget";
import { admissionKey, type TrustedClient } from "./keys";
import { readAdmissionReply, type AdmissionStage } from "./diagnostics";
import { connectRetentionGate, type RetentionGate } from "./retention";

const productionPrefix = "thinkstep:admission:{v1}";
const configurationKeySchema = /^[0-9a-f]{64}$/i;
const sessionSchema = z.uuid().toLowerCase();
const resultSchema = z.tuple([z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  z.number().int().min(0).max(90_000_000)]);

type Rejection = {
  readonly allowed: false;
  readonly status: 429 | 503;
  readonly code: "rate_limited" | "admission_unavailable" | "retention_unavailable";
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
const retentionUnavailable = (): Rejection => ({ ...unavailable(), code: "retention_unavailable" });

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
  prefix = productionPrefix, projectQuota?: ProjectQuotaAuthority, acceptance?: AcceptanceBudget,
  retention?: RetentionGate,
) {
  const quota = quotaSchema.safeParse(rawQuota);
  const configuration = quota.success && Date.parse(quota.data.verifiedAt) <= Date.now() &&
    secret instanceof Uint8Array && secret.length === 32 && evaluate &&
    (/^thinkstep:admission:\{(?:v1|task13a-[a-f0-9]{16})\}$/.test(prefix) ||
      prefix === freshRedisPrefix) &&
    (prefix !== freshRedisPrefix || projectQuota !== undefined)
    ? { quota: quota.data, key: Buffer.from(secret), evaluate } : undefined;

  async function check(stage: AdmissionStage, checks: Check[]): Promise<AdmissionDecision> {
    if (!configuration) return unavailable();
    try {
      const reply = await readAdmissionReply(stage,
        () => configuration.evaluate(checks.map(c => c.key), checks.map(c => c.window)), resultSchema);
      if (!reply) return unavailable();
      const [allowed, retryMs] = reply;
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
      if (retention && !await retention.healthy()) return retentionUnavailable();
      if (acceptance) { const reserved = await acceptance("start"); if (!reserved.allowed) return reserved; }
      const admitted = await check("start", [{ key: admissionKey(configuration.key, prefix, "start", client), window: fixed(3, tenMinutesMs) }]);
      if (!admitted.allowed) return admitted;
      return retention && !await retention.start() ? retentionUnavailable() : admitted;
    },
    async validateCredential(client: TrustedClient | null, call: GeminiCall): Promise<AdmissionDecision> {
      const checks = providerChecks(call);
      if (!configuration || !client || !checks) return unavailable();
      const global = await reserveProjectQuota(call);
      if (!global.allowed) return global;
      return check("credential", [{ key: admissionKey(configuration.key, prefix, "credential", client), window: rolling(5, tenMinutesMs) },
        ...checks]);
    },
    async bindSession(sessionId: string): Promise<AdmissionDecision> {
      return acceptance ? acceptance("bind", sessionId) : { allowed: true };
    },
    async submit(client: TrustedClient | null, authenticatedSessionId: string, requestId?: string): Promise<AdmissionDecision> {
      const session = sessionSchema.safeParse(authenticatedSessionId);
      if (!configuration || !client || !session.success) return unavailable();
      if (retention && !await retention.healthy()) return retentionUnavailable();
      if (acceptance) {
        if (!requestId || !sessionSchema.safeParse(requestId).success) return unavailable();
        const reserved = await acceptance("submit", session.data, requestId); if (!reserved.allowed) return reserved;
      }
      return check("submit", [
        { key: admissionKey(configuration.key, prefix, "submit-client", client), window: rolling(20, minuteMs) },
        { key: admissionKey(configuration.key, prefix, "submit-session", session.data), window: rolling(5, minuteMs) },
      ]);
    },
    async providerCall(call: GeminiCall): Promise<AdmissionDecision> {
      const checks = providerChecks(call);
      if (!checks) return unavailable();
      if (retention && !await retention.healthy()) return retentionUnavailable();
      if (acceptance) { const reserved = await acceptance("dispatch", String(call.inputTokens)); if (!reserved.allowed) return reserved; }
      const global = await reserveProjectQuota(call);
      return global.allowed ? check("provider", checks) : global;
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
  let client: ReturnType<typeof upstashClient>;
  try { client = upstashClient(fresh ? freshRedisUrl(url) : url, process.env.UPSTASH_REDIS_REST_TOKEN); }
  catch { /* Missing or mismatched target pins leave admission disabled. */ }
  let quota: VerifiedQuota | undefined;
  try { quota = JSON.parse(process.env.THINKSTEP_GEMINI_QUOTAS ?? "null") ?? undefined; } catch { /* Disabled. */ }
  const prefix = fresh ? freshRedisPrefix : productionPrefix;
  let authority: ProjectQuotaAuthority | undefined;
  let acceptance: AcceptanceBudget | undefined;
  try {
    const config = projectQuotaConfigSchema.parse({
      quota, epoch: process.env.THINKSTEP_QUOTA_EPOCH,
      allocation: JSON.parse(process.env.THINKSTEP_QUOTA_ALLOCATION ?? "null"),
    });
    if (client && secret) {
      const evaluate = (script: string, keys: string[], args: string[]) => client!.eval(script, keys, args);
      authority = createProjectQuotaAuthority(evaluate, config, secret, prefix);
      if (process.env.THINKSTEP_ADMISSION_PROXY === "owner-loopback") {
        acceptance = createAcceptanceBudget(evaluate, acceptanceKey(secret, prefix, config.quota.projectId,
          config.quota.model, config.epoch), { projectId: config.quota.projectId, model: config.quota.model, epoch: config.epoch });
      }
    }
  } catch { /* Missing verified allocation or epoch leaves the authority absent. */ }
  return createAdmission(client ? (keys, windows) => client!.eval(admissionScript, keys, [JSON.stringify(windows)]) : undefined,
    quota, secret, prefix, process.env.THINKSTEP_ADMISSION_PROXY === "owner-loopback" && !acceptance ? undefined : authority,
    acceptance, fresh ? connectRetentionGate() : undefined);
}
