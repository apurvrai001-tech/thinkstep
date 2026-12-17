import { expect, it } from 'vitest'
import { boardLayout } from './layout'
import { measureStrokeText } from './stroke-text'
import { initialBoardActions, type BoardAction } from './types'
import { boardActionsForReply } from './tutor-actions'
import { referenceTrace, referenceResult } from '../tutoring/concept-card'

it.each([266, 338, 376, 690])('keeps every written line inside its own space at %ipx', width => {
  const hints: BoardAction[] = [...initialBoardActions,
    { type: 'writeEquation', anchor: 'center', text: 'mid = floor((low + high) / 2)' },
    { type: 'writeNote', anchor: 'center', color: 'blue', text: 'Average current low and high indices' }]
  const solution = boardActionsForReply({ kind: 'worked_solution', trace: referenceTrace, result: referenceResult }, true)
  for (const sequence of [hints, solution]) {
    for (let count = 1; count <= sequence.length; count++) {
      const sheet = boardLayout(sequence.slice(0, count), width)
      let bottom = sheet.y + sheet.cell + 44
      for (const row of sheet.rows) {
        row.lines.forEach((line, i) => {
          const size = measureStrokeText(line, sheet.fontSize)
          const y = row.y + i * sheet.lineHeight
          expect(y - size.height / 2).toBeGreaterThan(bottom + 2)
          expect(size.width + 2 * sheet.margin).toBeLessThan(width)
          bottom = y + size.height / 2
        })
      }
      expect(bottom).toBeLessThan(sheet.height)
    }
  }
})
