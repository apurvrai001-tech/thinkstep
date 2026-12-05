import assert from 'node:assert/strict'
import { test } from 'vitest'
import { sanitizeBoardActions } from './types'

test('keeps only allowlisted board actions', () => {
  assert.deepEqual(
    sanitizeBoardActions([
      { type: 'setRange', low: 0, high: 8 },
      { type: 'runCode', code: 'alert(1)' },
      { type: 'pointToIndex', index: 4, label: 'mid = 4' },
    ]),
    [
      { type: 'setRange', low: 0, high: 8 },
      { type: 'pointToIndex', index: 4, label: 'mid = 4' },
    ],
  )
})

test('rejects invalid indices and inverted ranges', () => {
  assert.deepEqual(
    sanitizeBoardActions([
      { type: 'pointToIndex', index: 99, label: 'outside' },
      { type: 'setRange', low: 7, high: 2 },
      { type: 'circleIndex', index: -1, color: 'green' },
    ]),
    [],
  )
})

test('truncates tutor-written content', () => {
  const actions = sanitizeBoardActions([
    {
      type: 'writeNote',
      text: 'x'.repeat(200),
      anchor: 'bottom-left',
      color: 'blue',
    },
  ])
  assert.equal(actions.length, 1)
  assert.equal(actions[0].type, 'writeNote')
  if (actions[0].type === 'writeNote') assert.equal(actions[0].text.length, 56)
})
