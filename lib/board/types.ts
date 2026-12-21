/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
export type BoardAnchor = 'top-left' | 'top-center' | 'center' | 'bottom-left' | 'bottom-center'

export type BoardColor = 'ink' | 'blue' | 'red' | 'green'

export type BoardAction =
  | { type: 'setRange'; low: number; high: number }
  | { type: 'pointToIndex'; index: number; label: string }
  | { type: 'writeEquation'; text: string; anchor: BoardAnchor }
  | { type: 'crossOutRange'; from: number; to: number }
  | { type: 'circleIndex'; index: number; color: BoardColor }
  | { type: 'writeNote'; text: string; anchor: BoardAnchor; color: BoardColor }
  | { type: 'clearTutorLayer' }

export type Point = {
  x: number
  y: number
  pressure: number
}

export type LearnerStroke = {
  id: string
  color: '#15202b' | '#2463eb' | '#d9473f'
  width: number
  mode: 'pen' | 'eraser'
  points: Point[]
}

const anchors: BoardAnchor[] = ['top-left', 'top-center', 'center', 'bottom-left', 'bottom-center']
const colors: BoardColor[] = ['ink', 'blue', 'red', 'green']

const integerInArray = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8

export function sanitizeBoardActions(value: unknown): BoardAction[] {
  if (!Array.isArray(value)) return []

  return value.slice(0, 16).flatMap((raw): BoardAction[] => {
    if (!raw || typeof raw !== 'object' || !('type' in raw)) return []
    const action = raw as Record<string, unknown>

    switch (action.type) {
      case 'setRange':
        if (
          integerInArray(action.low) &&
          integerInArray(action.high) &&
          Number(action.low) <= Number(action.high)
        ) {
          return [{ type: 'setRange', low: Number(action.low), high: Number(action.high) }]
        }
        return []
      case 'pointToIndex':
        if (integerInArray(action.index) && typeof action.label === 'string') {
          return [
            {
              type: 'pointToIndex',
              index: Number(action.index),
              label: action.label.slice(0, 28),
            },
          ]
        }
        return []
      case 'writeEquation':
        if (
          typeof action.text === 'string' &&
          typeof action.anchor === 'string' &&
          anchors.includes(action.anchor as BoardAnchor)
        ) {
          return [
            {
              type: 'writeEquation',
              text: action.text.slice(0, 48),
              anchor: action.anchor as BoardAnchor,
            },
          ]
        }
        return []
      case 'crossOutRange':
        if (
          integerInArray(action.from) &&
          integerInArray(action.to) &&
          Number(action.from) <= Number(action.to)
        ) {
          return [
            {
              type: 'crossOutRange',
              from: Number(action.from),
              to: Number(action.to),
            },
          ]
        }
        return []
      case 'circleIndex':
        if (
          integerInArray(action.index) &&
          typeof action.color === 'string' &&
          colors.includes(action.color as BoardColor)
        ) {
          return [
            {
              type: 'circleIndex',
              index: Number(action.index),
              color: action.color as BoardColor,
            },
          ]
        }
        return []
      case 'writeNote':
        if (
          typeof action.text === 'string' &&
          typeof action.anchor === 'string' &&
          anchors.includes(action.anchor as BoardAnchor) &&
          typeof action.color === 'string' &&
          colors.includes(action.color as BoardColor)
        ) {
          return [
            {
              type: 'writeNote',
              text: action.text.slice(0, 56),
              anchor: action.anchor as BoardAnchor,
              color: action.color as BoardColor,
            },
          ]
        }
        return []
      case 'clearTutorLayer':
        return [{ type: 'clearTutorLayer' }]
      default:
        return []
    }
  })
}

export const initialBoardActions: BoardAction[] = [
  {
    type: 'writeNote',
    text: 'Find 31 with Binary Search',
    anchor: 'top-left',
    color: 'ink',
  },
  { type: 'setRange', low: 0, high: 8 },
]
