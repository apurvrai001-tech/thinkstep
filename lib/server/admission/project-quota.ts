import 'server-only'
import { z } from 'zod'
import { admissionScript, type Window } from './atomic'
import { admissionKey } from './keys'
import { admissionLimit, callSchema, minuteMs, pacificWindow, quotaSchema, type GeminiCall, type QuotaBudget } from './budget'
import type { AdmissionDecision, ProjectQuotaAuthority } from './index'
import { readAdmissionReply } from './diagnostics'

const allocationSchema = z.strictObject({
  rpm: z.number().int().positive().max(12),
  inputTpm: z.number().int().positive().max(200000),
  rpd: z.number().int().positive().max(400),
})
export const projectQuotaConfigSchema = z.strictObject({
  epoch: z.string().regex(/^[A-Za-z0-9_-]{16,80}$/),
  allocation: allocationSchema,
  quota: quotaSchema,
})
export type ProjectQuotaConfig = z.infer<typeof projectQuotaConfigSchema>
export type ProjectQuotaEval = (script: string, keys: string[], args: string[]) => Promise<unknown>

const resultSchema = z.tuple([z.union([z.literal(-1), z.literal(0), z.literal(1)]), z.number().int().min(0).max(90000000)])
const unavailable = (): AdmissionDecision => ({ allowed: false, status: 503, code: 'admission_unavailable', retryAfter: 1, retryable: true, attemptConsumed: false })

// Reuse the accepted counter algorithm, within the same atomic EVAL as the
// reconciliation guard. Missing active counters never start a fresh budget.
export const projectQuotaScript = `
if #KEYS ~= 4 then return {-1, 0} end
local ledgerKey = KEYS[4]
local KEYS = {KEYS[1], KEYS[2], KEYS[3]}
local rawLedger = redis.call("GET", ledgerKey)
if not rawLedger or string.len(rawLedger) > 4096 then return {-1, 0} end
local ledger = cjson.decode(rawLedger)
local declared = cjson.decode(ARGV[1])
local scope = cjson.decode(ARGV[3])
local tick = redis.call("TIME")
local tickMs = tonumber(tick[1]) * 1000 + math.floor(tonumber(tick[2]) / 1000)
if type(ledger) ~= "table" or ledger.epoch ~= ARGV[2]
  or ledger.projectId ~= scope[1] or ledger.model ~= scope[2]
  or type(ledger.validUntil) ~= "number" or ledger.validUntil <= tickMs
  or ledger.dayStart ~= declared[3].start or ledger.dayEnd ~= declared[3].endAt
  or type(ledger.expected) ~= "table" or #ledger.expected ~= 3 then return {-1, 0} end
for i, key in ipairs(KEYS) do
  local expiry = ledger.expected[i]
  if type(expiry) ~= "number" or expiry < 0 then return {-1, 0} end
  if expiry > tickMs and not redis.call("GET", key) then return {-1, 0} end
end
` + admissionScript.replace('return {1, 0}', `
ledger.expected = {}
for i, cell in ipairs(pending) do ledger.expected[i] = now + cell[2] end
redis.call("PSETEX", ledgerKey, math.floor(ledger.validUntil - now), cjson.encode(ledger))
return {1, 0}
`)

export function projectQuotaKeys(config: ProjectQuotaConfig, secret: Uint8Array, prefix: string) {
  const scope = [config.quota.projectId, config.quota.model]
  return ['project-rpm', 'project-tpm', 'project-rpd', 'project-reconciliation']
    .map(kind => admissionKey(secret, prefix, kind, ...scope))
}

export function createProjectQuotaAuthority(evaluate: ProjectQuotaEval, config: ProjectQuotaConfig, secret: Uint8Array, prefix: string): ProjectQuotaAuthority {
  const safe = projectQuotaConfigSchema.safeParse(config)
  return {
    async reserve(call: GeminiCall) {
      if (!safe.success || secret.length !== 32) return unavailable()
      const { quota, allocation, epoch } = safe.data
      const verified = Date.parse(quota.verifiedAt)
      if (verified > Date.now() || Date.now() - verified > 24 * 60 * minuteMs) return unavailable()
      const request = callSchema.safeParse(call)
      if (!request.success || call.projectId !== quota.projectId || call.model !== quota.model) return unavailable()
      const cap = (kind: keyof QuotaBudget) => Math.min(allocation[kind], admissionLimit(quota.limits[kind]),
        quota.sharedProjectLimits ? admissionLimit(quota.sharedProjectLimits[kind]) : Infinity)
      const [start, endAt] = pacificWindow(Date.now())
      const windows: Window[] = [
        { kind: 'rolling', limit: cap('rpm'), units: 1, window: minuteMs, bucket: 5000 },
        { kind: 'rolling', limit: cap('inputTpm'), units: call.inputTokens, window: minuteMs, bucket: 5000 },
        { kind: 'daily', limit: cap('rpd'), units: 1, start, endAt },
      ]
      try {
        const result = await readAdmissionReply('project_quota', () => evaluate(projectQuotaScript, projectQuotaKeys(safe.data, secret, prefix),
          [JSON.stringify(windows), epoch, JSON.stringify([quota.projectId, quota.model])]), resultSchema)
        if (!result) return unavailable()
        const [allowed, retryMs] = result
        if (allowed === 1 && retryMs === 0) return { allowed: true }
        if (allowed === 0 && retryMs > 0) return { allowed: false, status: 429, code: 'rate_limited',
          retryAfter: Math.ceil(retryMs / 1000), retryable: true, attemptConsumed: false }
      } catch { /* An uncertain reservation remains charged and blocks dispatch. */ }
      return unavailable()
    },
  }
}
