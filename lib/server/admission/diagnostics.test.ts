import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { readAdmissionReply } from './diagnostics'
import { createAdmission, upstashClient } from './index'
import { createAcceptanceBudget } from './acceptance'
import { createProjectQuotaAuthority } from './project-quota'
import { clientFromTrustedPeer } from './keys'
import { freshRedisPrefix } from '../fresh-staging.mjs'

const schema = z.tuple([z.number().int(), z.number().int().nonnegative()])
const privateValue = 'private learner credential capability redis-key ciphertext'
const quota = { source: 'ai-studio' as const, tier: 'free' as const, verifiedAt: new Date().toISOString(),
  projectId: 'synthetic', model: 'gemini-synthetic', limits: { rpm: 15, inputTpm: 250000, rpd: 500 } }
const secret = new Uint8Array(32)
const peer = clientFromTrustedPeer('127.0.0.1')
const call = { projectId: quota.projectId, model: quota.model, inputTokens: 1000 }
const events = () => vi.mocked(console.info).mock.calls.map(c => JSON.parse(c[0]))
beforeEach(() => vi.spyOn(console, 'info').mockImplementation(() => {}))
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

it.each([
  [new DOMException(privateValue, 'TimeoutError'), 'timeout'],
  [new TypeError(privateValue, { cause: Object.assign(new Error(privateValue), { code: 'UND_ERR_CONNECT_TIMEOUT' }) }), 'timeout'],
  [new TypeError(privateValue, { cause: new Error(privateValue) }), 'transport_failure'],
  [new DOMException(privateValue, 'AbortError'), 'transport_failure'],
  [Object.assign(new Error(privateValue), { code: 'ECONNRESET' }), 'transport_failure'],
  [Object.assign(new Error(privateValue), { name: 'UpstashJSONParseError' }), 'malformed_acknowledgement'],
  [Object.assign(new Error(privateValue), { name: 'UpstashError' }), 'unexpected_response'],
  [privateValue, 'unexpected_response'],
])('categorizes an exception without including its contents (%#)', async (error, reason) => {
  const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(137)
  expect(await readAdmissionReply('start', async () => { throw error }, schema)).toBeUndefined()
  clock.mockRestore()
  expect(events()).toEqual([{ component: 'thinkstep.tutor', schema: 1, event: 'admission_error',
    stage: 'start', reason, durationMs: 37 }])
  expect(JSON.stringify(events())).not.toContain(privateValue)
})

it.each([null, [1], ['1', 0], { result: [1, 0], privateValue }, [1, -1]].map(reply => ({ reply })))('rejects malformed replies without logging them (%#)', async ({ reply }) => {
  expect(await readAdmissionReply('submit', async () => reply, schema)).toBeUndefined()
  expect(events()).toEqual([expect.objectContaining({ stage: 'submit', reason: 'malformed_acknowledgement' })])
  expect(JSON.stringify(events())).not.toContain(privateValue)
})

it.each([[-1, 0], [1, 7], [0, 0]].map(reply => ({ reply })))('records an unexpected numeric response without changing the caller contract (%#)', async ({ reply }) => {
  expect(await readAdmissionReply('provider', async () => reply, schema)).toEqual(reply)
  expect(events()).toEqual([expect.objectContaining({ reason: 'unexpected_response' })])
})

it('does not report success or intentional quota rejection as an acknowledgement error', async () => {
  for (const reply of [[1, 0], [0, 1000]]) expect(await readAdmissionReply('start', async () => reply, schema)).toEqual(reply)
  expect(events()).toEqual([])
})

it.each(['start', 'submit', 'credential', 'provider'] as const)('identifies the ordinary %s gate and preserves 503', async stage => {
  const evaluate = vi.fn(async () => { throw new DOMException(privateValue, 'TimeoutError') })
  const service = createAdmission(evaluate, quota, secret)
  const decision = stage === 'start' ? await service.start(peer) : stage === 'submit' ? await service.submit(peer, randomUUID())
    : stage === 'credential' ? await service.validateCredential(peer, call) : await service.providerCall(call)
  expect(decision).toMatchObject({ allowed: false, status: 503, code: 'admission_unavailable' })
  expect(evaluate).toHaveBeenCalledOnce()
  expect(events()).toEqual([expect.objectContaining({ event: 'admission_error', stage, reason: 'timeout' })])
})

it.each(['start', 'bind', 'submit', 'dispatch'] as const)('retains the synthetic committed acceptance %s reservation on lost acknowledgement', async op => {
  let charged = 0
  const evaluate = vi.fn(async () => { charged += 1; throw new DOMException(privateValue, 'TimeoutError') })
  const budget = createAcceptanceBudget(evaluate, privateValue, { projectId: quota.projectId, model: quota.model, epoch: 'synthetic-epoch-01' })
  expect(await budget(op, randomUUID(), randomUUID())).toMatchObject({ allowed: false, status: 503 })
  expect(charged).toBe(1)
  expect(evaluate).toHaveBeenCalledOnce()
  expect(events()).toEqual([expect.objectContaining({ stage: `acceptance_${op}`, reason: 'timeout' })])
  expect(JSON.stringify(events())).not.toContain(privateValue)
})

it('retains synthetic acceptance/project charges and stops before local admission on lost project acknowledgement', async () => {
  let acceptanceCharge = 0, projectCharge = 0
  const projectEval = vi.fn(async () => { projectCharge += 1; throw new DOMException(privateValue, 'TimeoutError') })
  const authority = createProjectQuotaAuthority(projectEval, { epoch: 'synthetic-epoch-01', quota,
    allocation: { rpm: 6, inputTpm: 50000, rpd: 400 } }, secret, freshRedisPrefix)
  const local = vi.fn(async () => [1, 0])
  const budget = createAcceptanceBudget(async () => { acceptanceCharge += 1; return [1, 0] }, privateValue,
    { projectId: quota.projectId, model: quota.model, epoch: 'synthetic-epoch-01' })
  const service = createAdmission(local, quota, secret, freshRedisPrefix, authority, budget)
  expect(await service.providerCall(call)).toMatchObject({ status: 503 })
  expect(acceptanceCharge).toBe(1)
  expect(projectCharge).toBe(1)
  expect(projectEval).toHaveBeenCalledOnce()
  expect(local).not.toHaveBeenCalled()
  expect(events()).toEqual([expect.objectContaining({ stage: 'project_quota', reason: 'timeout' })])
})

it.each(['timeout', 'transport_failure', 'malformed_acknowledgement', 'unexpected_response'] as const)(
  'categorizes actual SDK %s after a synthetic committed ordinary start without retry/refund', async reason => {
    let acceptanceCharge = 0, ordinaryCharge = 0
    const fetch = vi.fn((_input: unknown, init: RequestInit) => {
      ordinaryCharge += 1
      if (reason === 'timeout') return new Promise<Response>((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason), { once: true })
      })
      if (reason === 'transport_failure') return Promise.reject(new TypeError(privateValue))
      if (reason === 'malformed_acknowledgement') return Promise.resolve(new Response(privateValue))
      return Promise.resolve(Response.json({ result: [1, 7] }))
    })
    vi.stubGlobal('fetch', fetch)
    const redis = upstashClient('https://synthetic.upstash.io', 'synthetic', 25)!
    const budget = createAcceptanceBudget(async () => { acceptanceCharge += 1; return [1, 0] }, privateValue,
      { projectId: quota.projectId, model: quota.model, epoch: 'synthetic-epoch-01' })
    const service = createAdmission((keys, windows) => redis.eval('synthetic Lua', keys, [JSON.stringify(windows)]),
      quota, secret, undefined, undefined, budget)
    expect(await service.start(peer)).toMatchObject({ allowed: false, status: 503 })
    expect(acceptanceCharge).toBe(1)
    expect(ordinaryCharge).toBe(1)
    expect(fetch).toHaveBeenCalledOnce()
    expect(events()).toEqual([expect.objectContaining({ stage: 'start', reason, durationMs: expect.any(Number) })])
    expect(JSON.stringify(events())).not.toContain(privateValue)
  })

it('does not inspect error messages or let logging failure alter fail-closed decisions', async () => {
  const error = new Error()
  Object.defineProperty(error, 'message', { get() { throw new Error('must not read raw message') } })
  Object.assign(error, { name: 'TimeoutError' })
  const service = createAdmission(async () => { throw error }, quota, secret)
  expect(await service.start(peer)).toMatchObject({ status: 503 })
  expect(events()).toEqual([expect.objectContaining({ reason: 'timeout' })])
  const original = console.info
  let decision: Awaited<ReturnType<typeof service.start>> | undefined
  let success: [number, number] | undefined
  try {
    console.info = () => { throw new Error('sink failed') }
    decision = await service.start(peer)
    success = await readAdmissionReply('start', async () => [1, 0], schema)
  } finally { console.info = original }
  expect(decision).toMatchObject({ status: 503 })
  expect(success).toEqual([1, 0])
})
