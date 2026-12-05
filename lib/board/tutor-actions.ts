import { sanitizeBoardActions, type BoardAction } from './types'
import type { Misconception, TutoringAction } from '../tutoring/types'

const hintNotes: Record<Misconception, BoardAction> = {
  incorrect_midpoint: {
    type: 'writeEquation',
    text: 'mid = floor((low + high) / 2)',
    anchor: 'center',
  },
  index_value_confusion: {
    type: 'writeNote',
    text: 'Indices 0..8 sit below each value',
    anchor: 'bottom-center',
    color: 'blue',
  },
  comparison_direction: {
    type: 'writeNote',
    text: 'Compare target 31 with middle value',
    anchor: 'bottom-center',
    color: 'blue',
  },
  boundary_update: {
    type: 'writeNote',
    text: 'Move low or high past mid',
    anchor: 'bottom-center',
    color: 'blue',
  },
  half_not_discarded: {
    type: 'writeNote',
    text: 'Discard the half that cannot hold 31',
    anchor: 'bottom-center',
    color: 'blue',
  },
  termination_condition: {
    type: 'writeNote',
    text: 'Check if value at mid equals 31',
    anchor: 'bottom-center',
    color: 'blue',
  },
  inspection_count: {
    type: 'writeNote',
    text: 'Count each middle element checked',
    anchor: 'bottom-center',
    color: 'blue',
  },
  insufficient_reasoning: {
    type: 'writeNote',
    text: 'Include low, high, mid, value, decision',
    anchor: 'bottom-center',
    color: 'blue',
  },
  unknown: {
    type: 'writeNote',
    text: 'Trace boundaries and each comparison',
    anchor: 'bottom-center',
    color: 'blue',
  },
}

export function boardActionsForReply(
  action: TutoringAction,
  workedSolutionAuthorized: boolean,
): BoardAction[] {
  if (action.kind === 'worked_solution' && workedSolutionAuthorized) {
    const actions: BoardAction[] = [{ type: 'clearTutorLayer' }]
    for (const step of action.trace) {
      actions.push({ type: 'setRange', low: step.low, high: step.high })
      actions.push({ type: 'pointToIndex', index: step.mid, label: `mid ${step.mid}: ${step.value}` })
      if (/^Set low\s*=/i.test(step.decision)) {
        actions.push({ type: 'crossOutRange', from: step.low, to: step.mid })
      } else if (/^Set high\s*=/i.test(step.decision)) {
        actions.push({ type: 'crossOutRange', from: step.mid, to: step.high })
      } else {
        actions.push({ type: 'circleIndex', index: step.mid, color: 'green' })
      }
    }
    actions.push({
      type: 'writeNote',
      text: `Index ${action.result.index} · ${action.result.inspectedElements} inspected`,
      anchor: 'bottom-center',
      color: 'green',
    })
    return sanitizeBoardActions(actions)
  }

  if (action.kind === 'hint') {
    return sanitizeBoardActions([hintNotes[action.gap ?? 'unknown']])
  }

  if (action.kind === 'clarify') {
    return sanitizeBoardActions([
      {
        type: 'writeNote',
        text: 'Clarify which step or boundary you mean',
        anchor: 'bottom-center',
        color: 'blue',
      },
    ])
  }

  if (action.kind === 'redirect') {
    return sanitizeBoardActions([
      {
        type: 'writeNote',
        text: 'Focus on finding 31 in the array above',
        anchor: 'bottom-center',
        color: 'blue',
      },
    ])
  }

  if (action.kind === 'summary') {
    return sanitizeBoardActions([
      {
        type: 'writeNote',
        text: 'Reasoning verified for target 31',
        anchor: 'bottom-center',
        color: 'green',
      },
    ])
  }

  return []
}
