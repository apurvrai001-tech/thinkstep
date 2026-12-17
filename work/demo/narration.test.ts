import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { demoNarration, startDemo, submitDemo } from './service'
import type { LearnerSubmission } from '@/lib/tutoring/schemas'

describe('scripted lesson narration', () => {
  it.each([
    'I am lost', 'My midpoint is 7', 'I keep the middle in the range',
    'I go left for a larger value', 'Is the index 31?', 'I keep both halves',
    'I stop once I reach the last box', 'I count every box I threw away',
    'Write me a song', 'Show me the worked solution', 'help',
    'Low 0, high 8, mid 4, value 23, set low to 5. Low 5, high 8, mid 6, value 38, set high to 5. Low 5, high 5, mid 5, value 31, found. Index 5, 3 inspections.',
  ])('serves audio only for the current authorized response to %s', async first => {
    const { sessionId, capability } = await startDemo({ apiVersion: 2 }).json()
    const auth = 'Bearer ' + capability
    const priorSubmissions: LearnerSubmission[] = []
    expect((await demoNarration({ sessionId, version: 1 }, auth)).status).toBe(409)
    for (const text of [first, 'I still cannot follow this', 'Still confused']) {
      const submission = { kind: 'message', text } as const
      const turn = await submitDemo({ apiVersion: 2, expectedVersion: priorSubmissions.length,
        idempotencyKey: randomUUID(), priorSubmissions, submission, sessionId }, auth).json()
      priorSubmissions.push(submission)
      const request = { sessionId, version: turn.version }
      expect((await demoNarration(request, null)).status).toBe(401)
      if (turn.version > 1) expect((await demoNarration({ ...request, version: turn.version - 1 }, auth)).status).toBe(409)
      const audio = await demoNarration(request, auth)
      expect(audio.status).toBe(200)
      expect(audio.headers.get('content-type')).toBe('audio/mpeg')
      expect((await audio.arrayBuffer()).byteLength).toBeGreaterThan(1000)
      if (turn.response.status === 'completed') break
    }
  })
})
