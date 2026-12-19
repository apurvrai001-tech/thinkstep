import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { ProviderError } from '../ai/provider'
import type { Transition } from '../tutoring/types'
import { createRun } from '../tutoring/policy'
import { createAcceptanceBudget } from './admission/acceptance'
import { createAdmission } from './admission'
import { createProjectQuotaAuthority } from './admission/project-quota'
import { clientFromTrustedPeer } from './admission/keys'
import { freshRedisPrefix } from './fresh-staging.mjs'
import { tutoringOrchestration } from './orchestration'

it.each(['project', 'acceptance'])('reserves assessment, retry and guidance and honors %s denial', async deniedBy => {
  const quota = { source: 'ai-studio' as const, tier: 'free' as const, verifiedAt: new Date().toISOString(),
    projectId: 'synthetic-project', model: 'gemini-synthetic', limits: { rpm: 10, inputTpm: 10000, rpd: 100 } }
  const secret = new Uint8Array(32).fill(17)
  const ledger = vi.fn().mockResolvedValueOnce([1, 0]).mockResolvedValueOnce([1, 0]).mockResolvedValueOnce([0, 60000])
  const authority = createProjectQuotaAuthority(ledger, { quota, epoch: 'synthetic_epoch_01',
    allocation: { rpm: 2, inputTpm: 1000, rpd: 10 } }, secret, freshRedisPrefix)
  const acceptanceEval = vi.fn<(script: string, keys: string[], args: string[]) => Promise<number[]>>().mockResolvedValue([1, 0])
  if (deniedBy === 'acceptance') acceptanceEval.mockResolvedValueOnce([1,0]).mockResolvedValueOnce([1,0]).mockResolvedValueOnce([1,0]).mockResolvedValueOnce([0,60000])
  const budget = createAcceptanceBudget(acceptanceEval, 'synthetic-acceptance', { ...quota, epoch: 'synthetic_epoch_01' })
  const admission = createAdmission(async () => [1, 0], quota, secret, freshRedisPrefix, authority, budget)
  const lease = { owner: randomUUID(), expiresAt: new Date(Date.now() + 45000).toISOString(),
    policyVersion: 'thinkstep-policy-v2', exerciseVersionId: '8', version: 0, hintsUsed: 0, clarificationUsed: false }
  const complete = vi.fn(async (receivedLease: unknown, transition: Transition, guidance: { guidance: string; source: string }) => {
    expect(receivedLease).toEqual(lease)
    return { projection: { response: transition.response, guidance: guidance.guidance, source: guidance.source } }
  })
  const repo = { reserve: vi.fn(async () => ({ status: 'reserved', lease, state: createRun() })),
    complete, fail: vi.fn(), startSession: vi.fn() } as unknown as Parameters<typeof tutoringOrchestration>[0]
  const generate = vi.fn().mockRejectedValueOnce(new ProviderError('unavailable', 'http_status', 503))
    .mockResolvedValueOnce({ assessment: { outcome: 'incorrect', uncertainty: 'none',
      evidence: [{ quote: 'Move high first.' }], gaps: [{ kind: 'boundary_update', step: 1, evidenceIndices: [0] }] } })
  const service = tutoringOrchestration(repo, admission, generate, '8', 'thinkstep-policy-v2', undefined,
    { projectId: quota.projectId, model: quota.model })
  await expect(service.submit(clientFromTrustedPeer('192.0.2.1'), {
    sessionId: randomUUID(), requestId: randomUUID(), capability: 'synthetic-capability',
    expectedVersion: 0, submission: { kind: 'message', text: 'Move high first.' }, priorSubmissions: [],
  })).rejects.toMatchObject({ status: 429, code: 'rate_limited' })
  expect(ledger).toHaveBeenCalledTimes(deniedBy === "project" ? 3 : 2)
  expect(acceptanceEval.mock.calls.map(call => call[2][4])).toEqual(["submit", "dispatch", "dispatch", "dispatch"])
  expect(generate).toHaveBeenCalledTimes(2)
  expect(complete).not.toHaveBeenCalled()
  expect(repo.fail).toHaveBeenCalledOnce()
})
