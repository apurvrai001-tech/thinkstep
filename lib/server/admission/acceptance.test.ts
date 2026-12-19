import { afterEach, expect, it, vi } from 'vitest'
import { createAcceptanceBudget } from './acceptance'
import { createAdmission } from './index'
import { clientFromTrustedPeer } from './keys'
import { clientFromOwnerRunner } from './loopback'
import { readJson } from '../http'
import { freshRedisPrefix } from '../fresh-staging.mjs'

afterEach(() => vi.unstubAllEnvs())

it('charges the acceptance budget before project/provider reservations and fails closed', async () => {
  const scope = { projectId: 'synthetic', model: 'gemini-synthetic', epoch: 'synthetic-epoch' }
  const evaluate = vi.fn().mockResolvedValueOnce([1,0]).mockResolvedValueOnce([0,1000]).mockRejectedValueOnce(Error('lost'))
  const budget = createAcceptanceBudget(evaluate,'synthetic-key',scope)
  const global = { reserve: vi.fn(async () => ({ allowed: true as const })) }
  const admission = createAdmission(async () => [1,0], { source: 'ai-studio', tier: 'free',
    verifiedAt: new Date().toISOString(), projectId: scope.projectId, model: scope.model,
    limits: { rpm: 15, inputTpm: 250000, rpd: 500 } }, new Uint8Array(32), freshRedisPrefix, global, budget)
  const call = { projectId: scope.projectId, model: scope.model, inputTokens: 4000 }
  expect(await admission.providerCall(call)).toEqual({allowed:true})
  expect(await admission.providerCall(call)).toMatchObject({status:429})
  expect(await admission.providerCall(call)).toMatchObject({status:503})
  expect(global.reserve).toHaveBeenCalledTimes(1)
  expect(await admission.start(null)).toMatchObject({status:503})
  expect(await admission.submit(clientFromTrustedPeer('127.0.0.1'),'invalid')).toMatchObject({status:503})
})

it('requires the launcher proof and refuses the owner adapter on Vercel', () => {
  vi.stubEnv('THINKSTEP_ADMISSION_PROXY','owner-loopback')
  vi.stubEnv('THINKSTEP_OWNER_RUNNER_PROOF','ab'.repeat(32))
  vi.stubEnv('VERCEL','')
  const req = new Request('http://127.0.0.1:3304',{headers:{
    'x-thinkstep-owner-proof':'ab'.repeat(32),'x-thinkstep-owner-peer':'127.0.0.1'}})
  expect(clientFromOwnerRunner(new Request(req.url))).toBeNull()
  expect(clientFromOwnerRunner(req)).toBe('127.0.0.1')
  vi.stubEnv('VERCEL','1')
  expect(clientFromOwnerRunner(req)).toBeNull()
})

it('uses the verified loopback origin when Next reconstructs localhost URLs', async () => {
  vi.stubEnv('THINKSTEP_ADMISSION_PROXY','owner-loopback')
  vi.stubEnv('THINKSTEP_OWNER_RUNNER_PROOF','ab'.repeat(32))
  vi.stubEnv('VERCEL','')
  const request = (proof: string, origin: string) => new Request('http://localhost:3304/api/tutor/start', {
    method: 'POST', headers: { origin, 'content-type': 'application/json',
      'x-thinkstep-owner-proof': proof, 'x-thinkstep-owner-peer': '127.0.0.1' }, body: '{}',
  })
  expect(await readJson(request('ab'.repeat(32),'http://127.0.0.1:3304'))).toEqual({})
  await expect(readJson(request('forged','http://127.0.0.1:3304'))).rejects.toThrow()
  await expect(readJson(request('ab'.repeat(32),'https://untrusted.example'))).rejects.toThrow()
})
