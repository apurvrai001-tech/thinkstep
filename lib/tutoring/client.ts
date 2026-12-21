/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { browserId } from '../browser-id'
import { z } from 'zod'
import { boardActionsForReply } from '../board/tutor-actions'
import { sanitizeBoardActions } from '../board/types'
import { exercise } from './exercise'
import { projectionMatchesVersion, projectionSchema } from './projection'
import type { LearnerSubmission } from './types'

export const MAX_SUBMISSION_LENGTH = 3000

const capabilitySchema = z.string().regex(/^v1\.[A-Za-z0-9_-]{1,80}\.[A-Za-z0-9_-]{43}$/)

const startSchema = z.strictObject({
  apiVersion: z.literal(2),
  sessionId: z.uuid(),
  capability: capabilitySchema,
  version: z.literal(0),
  exercise: z.strictObject({ values: z.array(z.number()).length(exercise.values.length).refine(values => values.every((value, index) => value === exercise.values[index])),
    target: z.literal(exercise.target), prompt: z.string().min(1).max(1000) }),
  response: z.strictObject({
    status: z.literal('active'), submissionCount: z.literal(0), hintsUsed: z.literal(0),
    clarificationUsed: z.literal(false), remainingSubmissions: z.literal(3), remainingHints: z.literal(2),
    workedSolutionAuthorized: z.literal(false), summaryRequired: z.literal(false),
  }),
})

const submitSchema = projectionSchema.extend({
  demoCapability: capabilitySchema.optional(),
  apiVersion: z.literal(2),
  version: z.number().int().min(1).max(3),
  boardActions: z.array(z.unknown()).max(16),
})
const errorSchema = z.object({ error: z.object({
  code: z.string(),
  retryable: z.boolean(),
  attemptConsumed: z.union([z.literal(false), z.literal('unknown')]),
}) })

export type RunProjection = z.output<typeof startSchema>['response'] | z.output<typeof submitSchema>['response']
export type WorkedSolutionAction = Extract<z.output<typeof submitSchema>['response']['action'], { kind: 'worked_solution' }>
export type Session = {
  sessionId: string
  capability: string
  version: number
  history: readonly LearnerSubmission[]
}
export type PendingTurn = {
  capability: string
  expectedVersion: number
  submission: LearnerSubmission
  body: string
}
export type RequestFailure = {
  message: string
  retryable: boolean
  retryAt?: number
  uncertain?: boolean
}

const messages: Record<string, string> = {
  rate_limited: 'Too many requests. Wait and try again.',
  quota: 'The tutor has reached its request limit. Wait and try again.',
  busy: 'This session is still processing. Retry the same submission.',
  lease_lost: 'The tutor could not finish this submission. Retry the same submission.',
  unavailable: 'The tutor is temporarily unavailable.',
  admission_unavailable: 'The tutor is temporarily unavailable.',
  configuration: 'The tutor is currently unavailable.',
  stale: 'This session advanced elsewhere. Start a new run to continue.',
  completed: 'This session has already ended. Start a new run to continue.',
  conflict: 'This submission conflicts with the session. Start a new run to continue.',
  invalid_or_expired: 'This session has expired or is unavailable. Start a new run to continue.',
  history_required: 'The original submissions are missing. Start a new run to continue.',
  invalid_request: 'The tutor could not verify this submission. Start a new run to continue.',
}

export function uncertainTurn(): RequestFailure {
  return { message: 'The result is uncertain. Retry the same submission to recover it.', retryable: true, uncertain: true }
}

export function readFailure(response: Response, payload: unknown, submitting: boolean): RequestFailure {
  const parsed = errorSchema.safeParse(payload)
  if (!parsed.success) {
    return submitting ? uncertainTurn() : { message: 'Could not start the tutoring session.', retryable: true }
  }
  const error = parsed.data.error
  const uncertain = submitting && error.attemptConsumed === 'unknown'
  const seconds = response.headers.get('Retry-After')
  const retryAt = seconds && /^\d{1,8}$/.test(seconds) ? Date.now() + Number(seconds) * 1000 : undefined
  return {
    message: uncertain ? uncertainTurn().message : messages[error.code] ?? 'The tutor could not complete this request.',
    retryAt,
    retryable: error.retryable || uncertain,
    uncertain,
  }
}

export function parseStart(payload: unknown) {
  return startSchema.parse(payload)
}

export function snapshotTurn(session: Session, submission: LearnerSubmission, idempotencyKey = browserId()): PendingTurn {
  return {
    capability: session.capability, expectedVersion: session.version, submission,
    body: JSON.stringify({
      apiVersion: 2, sessionId: session.sessionId, expectedVersion: session.version,
      idempotencyKey, submission, priorSubmissions: session.history,
    }),
  }
}

export function parseTurn(payload: unknown, pending: PendingTurn) {
  const parsed = submitSchema.parse(payload)
  if (parsed.version !== pending.expectedVersion + 1 || !projectionMatchesVersion(parsed, pending.expectedVersion)) {
    throw new Error('Invalid tutoring version or projection')
  }
  const expectedBoard = boardActionsForReply(parsed.response.action, parsed.response.workedSolutionAuthorized)
  const boardActions = sanitizeBoardActions(parsed.boardActions)
  if (boardActions.length !== parsed.boardActions.length || JSON.stringify(boardActions) !== JSON.stringify(expectedBoard)) {
    throw new Error('Invalid tutoring board projection')
  }
  return { ...parsed, boardActions }
}
