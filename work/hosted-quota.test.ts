import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomBytes } from 'node:crypto'
import { Redis } from '@upstash/redis'
import { expect, it } from 'vitest'
import { createProjectQuotaAuthority, projectQuotaKeys, type ProjectQuotaConfig } from '../lib/server/admission/project-quota'
import { freshRedisUrl } from '../lib/server/fresh-staging.mjs'

const enabled = process.env.THINKSTEP_HOSTED_QUOTA_FIXTURE === '1'
it.skipIf(!enabled)('checks the project quota Lua on restricted Redis with isolated synthetic state', async () => {
  const env = parseEnv(readFileSync('.env.local', 'utf8'))
  Object.assign(process.env, { THINKSTEP_FRESH_REDIS_HOST: env.THINKSTEP_FRESH_REDIS_HOST })
  const url = freshRedisUrl(env.UPSTASH_REDIS_REST_URL)
  const db = new Redis({ url, token: env.UPSTASH_REDIS_REST_TOKEN, retry: false,
    enableTelemetry: false, enableAutoPipelining: false, readYourWrites: false,
    signal: () => AbortSignal.timeout(5000) })
  const second = new Redis({ url, token: env.UPSTASH_REDIS_REST_TOKEN, retry: false,
    enableTelemetry: false, enableAutoPipelining: false, readYourWrites: false,
    signal: () => AbortSignal.timeout(5000) })
  const unique = randomBytes(16).toString('hex')
  const prefix = 'thinkstep:staging15b1:{v1}:fixture:' + unique
  const secret = randomBytes(32)
  const now = Date.now()
  const config: ProjectQuotaConfig = { epoch: unique, allocation: { rpm: 2, inputTpm: 1000, rpd: 10 },
    quota: { source: 'ai-studio', tier: 'free', verifiedAt: new Date(now).toISOString(),
      projectId: 'synthetic-' + unique, model: 'gemini-synthetic', limits: { rpm: 10, inputTpm: 10000, rpd: 100 } } }
  const keys = projectQuotaKeys(config, secret, prefix)
  if (!keys.every(key => key.startsWith(prefix + ':'))) throw new Error('Fixture escaped namespace')
  expect(await Promise.all(keys.map(key => db.get(key)))).toEqual([null, null, null, null])
  const execute = (client: Redis) => createProjectQuotaAuthority(async (script, scriptKeys, args) => {
    if (JSON.stringify(scriptKeys) !== JSON.stringify(keys)) throw new Error('Unexpected script key')
    try {
      const fixture = script.replace('pending[i][2], pending[i][1]', 'math.min(pending[i][2], 300000), pending[i][1]')
      return await client.eval(fixture, scriptKeys, args)
    } catch (error) {
      console.info('Fixture EVAL error', String((error as Error).message).split('command was:')[0].slice(0, 250))
      throw error
    }
  }, config, secret, prefix)
  const authority = execute(db)
  const otherWorker = execute(second)
  const call = { projectId: config.quota.projectId, model: config.quota.model, inputTokens: 25 }
  const seed = async () => {
    const { pacificWindow } = await import('../lib/server/admission/budget')
    const [dayStart, dayEnd] = pacificWindow(Date.now())
    await db.psetex(keys[3], 300000, JSON.stringify({ epoch: config.epoch, projectId: call.projectId, model: call.model,
      dayStart, dayEnd, validUntil: Math.min(dayEnd, Date.now() + 300000), expected: [0,0,0] }))
  }
  try {
    expect(await authority.reserve(call)).toMatchObject({ allowed: false, status: 503 })
    expect(await Promise.all(keys.map(key => db.get(key)))).toEqual([null, null, null, null])
    await seed()
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? otherWorker : authority).reserve(call)))
    expect(results.filter(result => result.allowed)).toHaveLength(2)
    expect(results.filter(result => !result.allowed && result.status === 429)).toHaveLength(10)
    expect(await otherWorker.reserve(call)).toMatchObject({ allowed: false, status: 429 })
    const ledger = await db.get<{ validUntil: number }>(keys[3])
    expect(ledger!.validUntil).toBeLessThanOrEqual(Date.now() + 300000)
    // Lose only a synthetic active counter and verify the remaining synthetic
    // metadata prevents a reset to fresh quota.
    await db.psetex(keys[0], 1, "synthetic-expired")
    await expect.poll(() => db.get(keys[0])).toBeNull()
    expect(await authority.reserve(call)).toMatchObject({ allowed: false, status: 503 })
    await Promise.all(keys.map(key => db.psetex(key, 1, "synthetic-expired")))
    await expect.poll(async () => Promise.all(keys.map(key => db.get(key)))).toEqual([null,null,null,null])
    expect(await otherWorker.reserve(call)).toMatchObject({ allowed: false, status: 503 })
    console.info('PASS hosted fixture · 2 atomic grants / 10 denials, new worker, missing ledger/counter denial, bounded TTLs')
  } finally {
    await Promise.all(keys.map(key => db.psetex(key, 1, "synthetic-expired")))
    await expect.poll(async () => Promise.all(keys.map(key => db.get(key)))).toEqual([null,null,null,null])
    expect(await Promise.all(keys.map(key => db.get(key)))).toEqual([null, null, null, null])
    console.info('PASS hosted fixture cleanup · all four synthetic keys absent')
  }
}, 60000)
