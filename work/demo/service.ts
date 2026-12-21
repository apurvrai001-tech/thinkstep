/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { boardActionsForReply } from '@/lib/board/tutor-actions'
import { MAX_SUBMISSION_LENGTH } from '@/lib/tutoring/client'
import { deterministicGuidance } from '@/lib/tutoring/deterministic-guidance'
import { exercise } from '@/lib/tutoring/exercise'
import { createRun, earliestGap, evaluateTransition } from '@/lib/tutoring/policy'
import { submissionSchema } from '@/lib/tutoring/schemas'
import type { LearnerSubmission, RunState } from '@/lib/tutoring/types'
import type { Misconception } from '@/lib/tutoring/types'
import { assessDemo, confused } from './assessment'

export const demoSubmission = submissionSchema.refine(value => value.kind !== 'message' || value.text.length <= MAX_SUBMISSION_LENGTH)
export const demoStartSchema = z.strictObject({ apiVersion: z.literal(2) })
export const demoSubmitSchema = demoStartSchema.extend({
  sessionId: z.uuid(),
  idempotencyKey: z.uuid(),
  expectedVersion: z.number().int().min(0).max(2),
  submission: demoSubmission,
  priorSubmissions: z.array(demoSubmission).max(2),
})

type DemoSession = {
  capability: string
  run: RunState
  replies: Map<string, { request: string; reply: ReturnType<typeof projectDemoTurn> }>
}

const sessions = new Map<string, DemoSession>()
const maxSessions = 32

const explanations: Record<Misconception, string> = {
  incorrect_midpoint: 'Think of low and high as bookmarks. The midpoint is the position halfway between those bookmarks, rounded down.',
  boundary_update: 'Think of the boundaries as bookends around the candidates. Once a checked position misses, the new bookend goes past it.',
  comparison_direction: 'Imagine the array as a number line. Smaller values sit to the left of the middle value and larger ones sit to its right.',
  index_value_confusion: 'Picture numbered lockers. An index is the locker number. The value is what you find inside.',
  inspection_count: 'An inspection is one look inside a middle box. Crossing out a group of boxes takes no extra looks.',
  termination_condition: 'A smaller range still contains candidates. A match happens when the value you actually inspect equals the target.',
  half_not_discarded: 'Imagine searching a dictionary. A middle entry tells you which entire side you can skip.',
  insufficient_reasoning: 'Picture a row of covered boxes in sorted order. The first move is to mark the two ends of the part you can still search.',
  unknown: 'Picture a row of sorted boxes. A comparison at the middle narrows the part you still need to search.',
}

const secondExplanation: Record<Misconception, string> = {
  incorrect_midpoint: 'Count the spaces between the two ends. Move half that distance from the lower end, leaving out any half space.',
  boundary_update: 'Cover the middle box after a mismatch. The first uncovered box on the surviving side becomes the new edge.',
  comparison_direction: 'Read the row from small to large. All the boxes before the one you opened hold smaller numbers.',
  index_value_confusion: 'Point at a box first, then read its contents. Those are two different numbers in your trace.',
  inspection_count: 'Make one tally mark whenever you compare a middle value with the target. Your total is the number of tally marks.',
  termination_condition: 'Opening the last possible box still counts as a comparison. Read its contents before deciding whether you found the target.',
  half_not_discarded: 'Suppose the middle value is too small. Everything smaller than it also fails the same comparison.',
  insufficient_reasoning: 'Lay a finger on the first box and another on the last. The numbers under your fingers describe the starting search range.',
  unknown: 'Tell the story of one comparison. Start with the box you opened and which side could still contain the target.',
}

export function projectDemoTurn(transition: ReturnType<typeof evaluateTransition>) {
  const { response } = transition
  const turn = transition.run.turns.at(-1)
  const difficulty = turn?.submission.kind === 'message' && confused.test(turn.submission.text)
  let guidance = deterministicGuidance(transition)
  if (response.action.kind === 'hint') {
    const gap = response.action.gap ?? 'unknown'
    const prior = transition.run.turns.at(-2)
    const repeated = prior && earliestGap(prior.assessment)?.kind === gap
    const acknowledge = difficulty ? 'That can be tricky. ' : ''
    const explanation = repeated ? secondExplanation[gap] : explanations[gap]
    const prompt = gap === 'insufficient_reasoning' ? 'Which positions would you mark?' : guidance
    guidance = acknowledge + explanation + ' ' + prompt
  } else if (response.action.kind === 'worked_solution') {
    const lead = response.action.redirectFirst ? 'Please keep submissions focused on the exercise. ' : difficulty ? 'That step can be tricky. ' : ''
    guidance = lead + 'The worked solution is ready. Follow each comparison on the board, then review your next practice step.'
  } else if (response.action.kind === 'summary') {
    guidance = 'You traced the search successfully. Your summary shows what you demonstrated and what to try next.'
  }
  return {
    apiVersion: 2,
    version: response.submissionCount,
    response,
    guidance,
    source: { assessment: 'rule_based', guidance: 'rule_based', fallback: false },
    boardActions: boardActionsForReply(response.action, response.workedSolutionAuthorized),
  }
}

export function demoJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
}

export function demoError(code: string, status: number) {
  return demoJson({ error: { code, retryable: false, attemptConsumed: false } }, status)
}

export function startDemo(input: unknown) {
  if (!demoStartSchema.safeParse(input).success) return demoError('invalid_request', 400)
  if (sessions.size >= maxSessions) {
    const oldest = sessions.keys().next().value
    if (oldest) sessions.delete(oldest)
  }
  const sessionId = randomUUID()
  const capability = 'v1.demo.' + randomBytes(32).toString('base64url')
  sessions.set(sessionId, { capability, run: createRun(), replies: new Map() })

  return demoStartReply(sessionId, capability)
}

export function demoStartReply(sessionId: string, capability: string) {
  return demoJson({
    apiVersion: 2, sessionId, capability, version: 0, exercise,
    response: { status: 'active', submissionCount: 0, hintsUsed: 0, clarificationUsed: false,
      remainingSubmissions: 3, remainingHints: 2, workedSolutionAuthorized: false, summaryRequired: false },
  })
}

export function submitDemo(input: unknown, authorization: string | null) {
  const parsed = demoSubmitSchema.safeParse(input)
  if (!parsed.success) return demoError('invalid_request', 400)
  const turn = parsed.data
  const session = sessions.get(turn.sessionId)
  if (!session || authorization !== 'Bearer ' + session.capability) return demoError('invalid_or_expired', 401)

  const request = JSON.stringify(turn)
  const prior = session.replies.get(turn.idempotencyKey)
  if (prior) return prior.request === request ? demoJson(prior.reply) : demoError('conflict', 409)
  if (session.run.status === 'completed') return demoError('completed', 409)
  if (turn.expectedVersion !== session.run.turns.length) return demoError('stale', 409)
  if (JSON.stringify(turn.priorSubmissions) !== JSON.stringify(session.run.turns.map(value => value.submission))) {
    return demoError('invalid_request', 400)
  }

  const transition = evaluateDemoTurn(session.run, turn.submission)
  const reply = projectDemoTurn(transition)
  session.run = transition.run
  session.replies.set(turn.idempotencyKey, { request, reply })
  return demoJson(reply)
}

export function evaluateDemoTurn(run: RunState, submission: LearnerSubmission) {
  const text = submission.kind === 'message' ? submission.text : ''
  const priorTurn = run.turns.at(-1)
  const previousGap = priorTurn && earliestGap(priorTurn.assessment)?.kind
  return evaluateTransition(run, submission, text.trim() ? assessDemo(text, previousGap) : undefined)
}

// Only the current server-authorized reply can be narrated. The client cannot
// request text or a file path, and learner quotations never enter the audio set.
export async function demoNarration(input: unknown, authorization: string | null) {
  const parsed = z.strictObject({ sessionId: z.uuid(), version: z.number().int().min(1).max(3) }).safeParse(input)
  if (!parsed.success) return demoError('invalid_request', 400)
  const session = sessions.get(parsed.data.sessionId)
  if (!session || authorization !== 'Bearer ' + session.capability) return demoError('invalid_or_expired', 401)
  const reply = Array.from(session.replies.values()).at(-1)?.reply
  if (!reply || reply.version !== parsed.data.version) return demoError('stale', 409)
  return renderDemoNarration(reply.guidance)
}

export async function renderDemoNarration(guidance: string) {
  const sentences = guidance.trim().split(/(?<=[.?!])\s+/)
  try {
    const chunks = await Promise.all(sentences.map(sentence => {
      const id = createHash('sha256').update(sentence).digest('hex')
      return readFile(join(process.cwd(), 'work/demo/narration', id + '.mp3'))
    }))
    return new Response(Buffer.concat(chunks), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } })
  } catch {
    return demoError('audio_unavailable', 503)
  }
}
