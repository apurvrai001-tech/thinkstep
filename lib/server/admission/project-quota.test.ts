import { afterEach, expect, it, vi } from 'vitest'
import { createProjectQuotaAuthority, projectQuotaKeys, type ProjectQuotaConfig, type ProjectQuotaEval } from './project-quota'
import { createAdmission, connectAdmission } from './index'
import { freshRedisPrefix } from '../fresh-staging.mjs'

const secret = new Uint8Array(32).fill(17)
const config = (): ProjectQuotaConfig => ({
  epoch: 'synthetic_epoch_01', allocation: { rpm: 2, inputTpm: 1000, rpd: 10 },
  quota: { source: 'ai-studio', tier: 'free', verifiedAt: new Date().toISOString(),
    projectId: 'synthetic-project', model: 'gemini-synthetic', limits: { rpm: 10, inputTpm: 10000, rpd: 100 } },
})
const call = { projectId: 'synthetic-project', model: 'gemini-synthetic', inputTokens: 40 }
afterEach(() => vi.unstubAllEnvs())

it('charges every provider request before dispatch and keeps unknown reservations spent', async () => {
  const atomic = vi.fn().mockResolvedValueOnce([1, 0]).mockRejectedValueOnce(new Error('uncertain'))
  const authority = createProjectQuotaAuthority(atomic, config(), secret, freshRedisPrefix)
  const local = vi.fn().mockResolvedValue([1, 0])
  const admission = createAdmission(local, config().quota, secret, freshRedisPrefix, authority)
  expect(await admission.providerCall(call)).toEqual({ allowed: true })
  expect(await admission.providerCall(call)).toMatchObject({ allowed: false, status: 503 })
  expect(local).toHaveBeenCalledTimes(1)
  expect(atomic).toHaveBeenCalledTimes(2)
  const [, keys, args] = atomic.mock.calls[0]
  expect(keys).toHaveLength(4)
  expect(JSON.parse(args[0]).map((w: { limit: number }) => w.limit)).toEqual([2, 1000, 10])
})

it.each([[-1, 0], [0, 2000], ['invalid'], null])('rejects missing/corrupt/denied state %j', async result => {
  const authority = createProjectQuotaAuthority(async () => result, config(), secret, freshRedisPrefix)
  expect(await authority.reserve(call)).toMatchObject({ allowed: false, status: Array.isArray(result) && result[0] === 0 ? 429 : 503 })
})

it('rejects stale verification and wrong scope without touching Redis', async () => {
  const evaluate = vi.fn()
  const stale = config(); stale.quota.verifiedAt = '2020-01-01T00:00:00Z'
  expect(await createProjectQuotaAuthority(evaluate, stale, secret, freshRedisPrefix).reserve(call)).toMatchObject({ status: 503 })
  expect(await createProjectQuotaAuthority(evaluate, config(), secret, freshRedisPrefix).reserve({ ...call, projectId: 'other' })).toMatchObject({ status: 503 })
  expect(evaluate).not.toHaveBeenCalled()
})

it('connects the quota authority only with an explicit verified allocation and epoch', () => {
  vi.stubEnv('THINKSTEP_FRESH_STAGING', '1')
  vi.stubEnv('THINKSTEP_FRESH_REDIS_HOST', 'synthetic.upstash.io')
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://synthetic.upstash.io')
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'synthetic')
  vi.stubEnv('THINKSTEP_ADMISSION_HMAC_KEY', 'ab'.repeat(32))
  vi.stubEnv('THINKSTEP_GEMINI_QUOTAS', JSON.stringify(config().quota))
  vi.stubEnv('THINKSTEP_QUOTA_EPOCH', '')
  expect(connectAdmission().projectQuotaReady).toBe(false)
  vi.stubEnv('THINKSTEP_QUOTA_EPOCH', config().epoch)
  vi.stubEnv('THINKSTEP_QUOTA_ALLOCATION', JSON.stringify(config().allocation))
  expect(connectAdmission().projectQuotaReady).toBe(true)
  expect(projectQuotaKeys(config(), secret, freshRedisPrefix)).toEqual(projectQuotaKeys(config(), secret, freshRedisPrefix))
})

it('uses the lower verified ceiling even when the operator allocation is larger', async () => {
  const settings = config()
  settings.quota.limits = { rpm: 2, inputTpm: 100, rpd: 5 }
  const evaluate = vi.fn<ProjectQuotaEval>().mockResolvedValue([1, 0])
  expect(await createProjectQuotaAuthority(evaluate, settings, secret, freshRedisPrefix).reserve(call)).toEqual({ allowed: true })
  const windows = JSON.parse(evaluate.mock.calls[0][2][0])
  expect(windows.map((w: { limit: number }) => w.limit)).toEqual([1, 80, 4])
})
