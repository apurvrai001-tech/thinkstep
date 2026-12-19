import 'server-only'
import { ownerRunnerConfigured } from './admission/loopback'
import { z } from 'zod'
import { quotaSchema } from './admission/budget'
import { projectQuotaConfigSchema } from './admission/project-quota'
import { assertFreshExercise, freshRuntimeUrl, freshRedisUrl } from './fresh-staging.mjs'
import { idSchema } from './postgres/crypto'

export function liveTutorEnabled() {
  return process.env.THINKSTEP_LIVE_ENABLED === '1' &&
    (process.env.THINKSTEP_ADMISSION_PROXY !== 'owner-loopback' || ownerRunnerConfigured())
}

export function readLiveConfig() {
  if (!liveTutorEnabled() || process.env.THINKSTEP_FRESH_STAGING !== '1' ||
      process.env.THINKSTEP_FRESH_QUOTA_CONFIRMED !== '1') throw new Error('LIVE_DISABLED')
  const projectId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/).parse(process.env.THINKSTEP_GEMINI_PROJECT_ID)
  const model = z.string().regex(/^gemini-[a-z0-9.-]+$/).parse(process.env.GEMINI_MODEL)
  const exerciseVersion = idSchema.parse(process.env.THINKSTEP_EXERCISE_VERSION_ID)
  const quota = quotaSchema.parse(JSON.parse(process.env.THINKSTEP_GEMINI_QUOTAS ?? 'null'))
  if (quota.projectId !== projectId || quota.model !== model ||
      Date.parse(quota.verifiedAt) > Date.now() || Date.now() - Date.parse(quota.verifiedAt) > 86400000) throw new Error('QUOTA_SCOPE')
  projectQuotaConfigSchema.parse({ quota, epoch: process.env.THINKSTEP_QUOTA_EPOCH,
    allocation: JSON.parse(process.env.THINKSTEP_QUOTA_ALLOCATION ?? 'null') })
  z.string().trim().min(20).max(256).parse(process.env.GEMINI_API_KEY)
  z.string().regex(/^[a-f0-9]{64}$/i).parse(process.env.THINKSTEP_ADMISSION_HMAC_KEY)
  z.string().trim().min(1).parse(process.env.UPSTASH_REDIS_REST_TOKEN)
  if (process.env.THINKSTEP_ADMISSION_PROXY !== 'vercel-direct' && !ownerRunnerConfigured()) throw new Error('UNTRUSTED_INGRESS')
  assertFreshExercise(exerciseVersion)
  for (const [name, role] of [
    ['THINKSTEP_RUNTIME_DATABASE_URL', 'thinkstep11_runtime_login'],
    ['THINKSTEP_POLICY_DATABASE_URL', 'thinkstep14_policy_login'],
  ]) {
    const url = new URL(freshRuntimeUrl(process.env[name]))
    if (decodeURIComponent(url.username) !== role || !url.password) throw new Error('DATABASE_ROLE')
  }
  freshRedisUrl(process.env.UPSTASH_REDIS_REST_URL)
  return { projectId, model, exerciseVersion }
}
