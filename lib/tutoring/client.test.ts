import { describe, expect, it } from 'vitest'
import { parseStart, parseTurn, readFailure, snapshotTurn } from './client'
import { exercise } from './exercise'

const session = {
  sessionId: 'e1040ae2-953c-4ed8-a2d2-af798e166e6a',
  capability: 'v1.fixture.' + 'a'.repeat(43),
  version: 0, history: [],
}
const key = '00000000-0000-4000-8000-000000000001'
const submission = { kind: 'message', text: '  low = 0\n' } as const
const pending = snapshotTurn(session, submission, key)
const hint = {
  apiVersion: 2, version: 1, guidance: 'Which boundary should move?',
  response: { status: 'active', submissionCount: 1, hintsUsed: 1, clarificationUsed: false,
    remainingSubmissions: 2, remainingHints: 1, workedSolutionAuthorized: false, summaryRequired: false,
    action: { kind: 'hint', level: 1, gap: 'boundary_update' } },
  source: { assessment: 'gemini', guidance: 'gemini', fallback: false },
  boardActions: [{ type: 'writeNote', text: 'Move low or high past mid', anchor: 'bottom-center', color: 'blue' }],
}

describe('tutor v2 browser contract', () => {
  it('retains the exact original submission and ordered history in the serialized snapshot', () => {
    const next = snapshotTurn({ ...session, version: 1, history: [submission] }, { kind: 'show_solution' }, key)
    expect(JSON.parse(next.body)).toEqual({ apiVersion: 2, sessionId: session.sessionId, expectedVersion: 1,
      idempotencyKey: key, submission: { kind: 'show_solution' }, priorSubmissions: [submission] })
    expect(next.body).not.toContain(session.capability)
    expect(next.capability).toBe(session.capability)
  })

  it('requires the v2 fresh-session projection and the fixed concept card', () => {
    const response = { submissionCount: 0, hintsUsed: 0, clarificationUsed: false, remainingSubmissions: 3,
      remainingHints: 2, summaryRequired: false, workedSolutionAuthorized: false, status: 'active' }
    const { sessionId, capability, version } = session
    expect(parseStart({ apiVersion: 2, sessionId, capability, version, response, exercise }).response).toEqual(response)
    expect(() => parseStart({ apiVersion: 2, sessionId, capability, version, response,
      exercise: { ...exercise, target: 5 } })).toThrow()
    expect(() => parseStart({ token: 'old-token', response, exercise })).toThrow()
  })

  it('accepts the authorized projection and refuses wrong version, counters or board scope', () => {
    expect(parseTurn(hint, pending)).toEqual(hint)
    expect(() => parseTurn({ ...hint, version: 2 }, pending)).toThrow()
    expect(() => parseTurn({ ...hint, response: { ...hint.response, workedSolutionAuthorized: true } }, pending)).toThrow()
    expect(() => parseTurn({ ...hint, boardActions: [{ type: 'circleIndex', index: 5, color: 'green' }] }, pending)).toThrow()
    expect(() => parseTurn({ ...hint, boardActions: [{ ...hint.boardActions[0], text: 'Index 5' }] }, pending)).toThrow()
  })

  it.each([
    [429, 'rate_limited', true, false],
    [409, 'busy', true, false],
    [503, 'unavailable', true, false],
    [503, 'outcome_unknown', true, 'unknown'],
    [409, 'stale', false, false],
    [400, 'history_required', false, false],
    [401, 'invalid_or_expired', false, false],
  ] as const)('handles HTTP %s %s with local copy and retry metadata', (status, code, retryable, attemptConsumed) => {
    const before = Date.now()
    const error = readFailure(new Response(null, { status, headers: { 'Retry-After': '5' } }),
      { error: { code, retryable, attemptConsumed, message: 'private implementation detail' } }, true)
    expect(error.retryable).toBe(retryable)
    expect(error.uncertain).toBe(attemptConsumed === 'unknown')
    expect(error.retryAt).toBeGreaterThanOrEqual(before + 5000)
    expect(error.message).not.toContain('private')
  })

  it('treats malformed submission errors as uncertain', () => {
    expect(readFailure(new Response(null, { status: 502 }), null, true)).toMatchObject({ uncertain: true, retryable: true })
  })
})
