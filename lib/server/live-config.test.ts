import { afterEach, describe, expect, it, vi } from 'vitest'
import { liveTutorEnabled, readLiveConfig } from './live-config'
import { getTutorOrchestration } from './tutor-api-config'

afterEach(() => vi.unstubAllEnvs())

function configured() {
  const values = {
    THINKSTEP_LIVE_ENABLED: '1', THINKSTEP_FRESH_STAGING: '1', THINKSTEP_FRESH_QUOTA_CONFIRMED: '1',
    THINKSTEP_GEMINI_PROJECT_ID: 'synthetic-project', GEMINI_MODEL: 'gemini-synthetic',
    GEMINI_API_KEY: 'synthetic-provider-key-for-tests',
    THINKSTEP_EXERCISE_VERSION_ID: '8', THINKSTEP_FRESH_EXERCISE_ID: '8',
    THINKSTEP_FRESH_NEON_HOST: 'ep-synthetic.ap-southeast-1.aws.neon.tech',
    THINKSTEP_FRESH_REDIS_HOST: 'synthetic.upstash.io',
    THINKSTEP_RUNTIME_DATABASE_URL: 'postgresql://thinkstep11_runtime_login:synthetic@ep-synthetic-pooler.ap-southeast-1.aws.neon.tech/thinkstep',
    THINKSTEP_POLICY_DATABASE_URL: 'postgresql://thinkstep14_policy_login:synthetic@ep-synthetic-pooler.ap-southeast-1.aws.neon.tech/thinkstep',
    UPSTASH_REDIS_REST_URL: 'https://synthetic.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'synthetic',
    THINKSTEP_ADMISSION_HMAC_KEY: 'ab'.repeat(32), THINKSTEP_ADMISSION_PROXY: 'vercel-direct',
    THINKSTEP_QUOTA_EPOCH: 'synthetic_epoch_01',
    THINKSTEP_QUOTA_ALLOCATION: JSON.stringify({ rpm: 2, inputTpm: 1000, rpd: 10 }),
    THINKSTEP_GEMINI_QUOTAS: JSON.stringify({ source: 'ai-studio', tier: 'free', verifiedAt: new Date().toISOString(),
      projectId: 'synthetic-project', model: 'gemini-synthetic', limits: { rpm: 10, inputTpm: 10000, rpd: 100 } }),
  }
  Object.entries(values).forEach(([name, value]) => vi.stubEnv(name, value))
}
describe('live configuration is closed by default', () => {
  it('rejects before creating live dependencies when the mode is off', () => {
    vi.stubEnv('THINKSTEP_LIVE_ENABLED', '')
    expect(liveTutorEnabled()).toBe(false)
    expect(() => getTutorOrchestration()).toThrow()
  })
  it('accepts consistent synthetic targets without opening a network connection', () => {
    configured()
    expect(readLiveConfig()).toEqual({ projectId: 'synthetic-project', model: 'gemini-synthetic', exerciseVersion: '8' })
    // Missing key rings still reject the actual live composition.
    expect(() => getTutorOrchestration()).toThrow()
  })
  it.each([
    ['THINKSTEP_LIVE_ENABLED', '0'], ['THINKSTEP_FRESH_STAGING', '0'], ['THINKSTEP_FRESH_QUOTA_CONFIRMED', ''],
    ['THINKSTEP_GEMINI_PROJECT_ID', 'other'], ['GEMINI_MODEL', 'gemini-other'],
    ['THINKSTEP_FRESH_EXERCISE_ID', '9'], ['THINKSTEP_QUOTA_EPOCH', ''],
    ['THINKSTEP_QUOTA_ALLOCATION', '{}'], ['THINKSTEP_GEMINI_QUOTAS', 'null'],
    ['THINKSTEP_ADMISSION_PROXY', ''], ['THINKSTEP_ADMISSION_HMAC_KEY', 'short'],
    ['THINKSTEP_POLICY_DATABASE_URL', 'postgresql://admin:synthetic@other.example/thinkstep'],
    ['THINKSTEP_FRESH_REDIS_HOST', 'other.upstash.io'],
  ])('rejects invalid %s', (name, value) => {
    configured(); vi.stubEnv(name, value)
    expect(() => readLiveConfig()).toThrow()
  })
})
