import 'server-only'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { createRun } from '@/lib/tutoring/policy'
import type { LearnerSubmission } from '@/lib/tutoring/types'
import {
  demoError, demoJson, demoStartReply, demoStartSchema, demoSubmission, demoSubmitSchema,
  evaluateDemoTurn, projectDemoTurn, renderDemoNarration,
} from './service'

const duration = 30 * 60 * 1000
const audioRequest = z.strictObject({
  sessionId: z.uuid(), version: z.number().int().min(1).max(3),
  priorSubmissions: z.array(demoSubmission).min(1).max(3),
})

function capability(secret: Buffer, sessionId: string, expires: number, history: readonly LearnerSubmission[]) {
  const signature = createHmac('sha256', secret)
    .update(JSON.stringify(['thinkstep-hosted-mock-v1', sessionId, expires, history]))
    .digest('base64url')
  return `v1.mock_${expires}.${signature}`
}

function expiryFor(secret: Buffer, sessionId: string, history: LearnerSubmission[], auth: string | null) {
  const expires = Number(auth?.match(/^Bearer v1\.mock_(\d{13})\.[A-Za-z0-9_-]{43}$/)?.[1])
  const now = Date.now()
  if (!auth || !Number.isSafeInteger(expires) || expires <= now || expires > now + duration) return
  const expected = 'Bearer ' + capability(secret, sessionId, expires, history)
  if (timingSafeEqual(Buffer.from(auth), Buffer.from(expected))) return expires
}

// Each receipt authenticates one bounded history. Any function instance can
// replay it with the same policy and derive the same result for an exact retry.
export function hostedDemo(action: string, input: unknown, auth: string | null) {
  const raw = process.env.RUN_STATE_SECRET
  if (!raw || !/^[a-f0-9]{64}$/i.test(raw)) return demoError('configuration', 503)
  const secret = Buffer.from(raw, 'hex')

  if (action === 'start') {
    if (!demoStartSchema.safeParse(input).success) return demoError('invalid_request', 400)
    const id = randomUUID()
    return demoStartReply(id, capability(secret, id, Date.now() + duration, []))
  }
  if (action !== 'submit' && action !== 'audio') return demoError('not_found', 404)
  const parsed = action === 'audio' ? audioRequest.safeParse(input) : demoSubmitSchema.safeParse(input)
  if (!parsed.success) return demoError('invalid_request', 400)
  const turn = parsed.data
  const version = 'version' in turn ? turn.version : turn.expectedVersion
  if (version !== turn.priorSubmissions.length) return demoError('stale', 409)
  const expires = expiryFor(secret, turn.sessionId, turn.priorSubmissions, auth)
  if (!expires) return demoError('invalid_or_expired', 401)

  let state = createRun()
  let last: ReturnType<typeof evaluateDemoTurn> | undefined
  for (const submission of turn.priorSubmissions) {
    if (state.status === 'completed') return demoError('completed', 409)
    last = evaluateDemoTurn(state, submission)
    state = last.run
  }

  if ('version' in turn) {
    if (!last) return demoError('stale', 409)
    return renderDemoNarration(projectDemoTurn(last).guidance)
  }
  if (state.status === 'completed') return demoError('completed', 409)
  const reply = projectDemoTurn(evaluateDemoTurn(state, turn.submission))
  return demoJson({ ...reply, demoCapability: capability(secret, turn.sessionId, expires, [...turn.priorSubmissions, turn.submission]) })
}
