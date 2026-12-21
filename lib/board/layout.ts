/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { measureStrokeText } from './stroke-text'
import type { BoardAction } from './types'

const fontSize = 16
const lineHeight = 27

function wrap(text: string, width: number) {
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/\s+/)) {
    if (current && measureStrokeText(current + ' ' + word, fontSize).width <= width) {
      current += ' ' + word
      continue
    }
    if (current) lines.push(current)
    current = ''
    for (const char of word) {
      if (current && measureStrokeText(current + char, fontSize).width > width) {
        lines.push(current)
        current = ''
      }
      current += char
    }
  }
  if (current) lines.push(current)
  return lines
}

export function boardLayout(actions: BoardAction[], width: number) {
  const margin = Math.max(18, Math.min(48, width * 0.06))
  const gap = Math.max(4, Math.min(12, width * 0.012))
  const cell = Math.min(66, (width - margin * 2 - gap * 8) / 9)
  const startX = (width - cell * 9 - gap * 8) / 2
  const y = 110
  let nextY = y + cell + 76
  const rows = actions.map(action => {
    const text = action.type === 'writeNote' || action.type === 'writeEquation' ? action.text
      : action.type === 'pointToIndex' ? action.label
      : action.type === 'setRange' ? `low ${action.low} · high ${action.high}` : ''
    const lines = wrap(text, Math.max(1, width - 2 * margin - 6))
    const row = { y: nextY, lines }
    if (lines.length) nextY += lines.length * lineHeight + 11
    return row
  })
  return { margin, gap, cell, startX, y, rows, lineHeight, fontSize, height: nextY + 24 }
}
