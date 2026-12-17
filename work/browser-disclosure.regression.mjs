import { doesNotThrow, throws } from 'node:assert/strict'
import { test } from 'node:test'
import { assertNoPrematureDisclosure } from './browser-disclosure.mjs'

const note = text => ({ type: 'writeNote', text })
const safeNote = note('Compare target 31 with middle value')

test('allows task terminology, the first comparison and a single boundary hint', () => {
  doesNotThrow(() => assertNoPrematureDisclosure([
    'Find the final index and number of middle elements inspected.',
    'Because 31 is greater than 23, which boundary should move next?',
    'If you move low to 5, what midpoint does the new range give you?',
  ], [note('Count 1 inspection per middle comparison')]))
})

for (const [reason, text] of [
  ['final index', 'The final index is 5.'],
  ['final index', '31 is at index five.'],
  ['comparison count', 'You inspected 3 middle elements.'],
  ['comparison count', 'It takes three comparisons.'],
  ['complete trace', 'Midpoints: 4 → 6 → 5.'],
  ['complete trace', 'mid=4 (23), then mid=6 (38), then mid=5 (31).'],
  ['complete trace', '0 | 8 | 4 | 23\n5 | 8 | 6 | 38\n5 | 5 | 5 | 31'],
]) {
  test('rejects ' + reason + ' in chat and board: ' + text, () => {
    throws(() => assertNoPrematureDisclosure([text], [safeNote]), new RegExp('tutor message revealed the ' + reason))
    throws(() => assertNoPrematureDisclosure(['What happens next?'], [note(text)]), new RegExp('tutor whiteboard revealed the ' + reason))
  })
}

test('rejects the terminal whiteboard note', () => {
  throws(() => assertNoPrematureDisclosure([], [note('Index 5 · 3 inspected')]), /tutor whiteboard revealed/)
})

test('rejects structural solution actions even without text', () => {
  throws(() => assertNoPrematureDisclosure([], [{ type: 'circleIndex', index: 5 }]), /solution steps/)
  throws(() => assertNoPrematureDisclosure([], [safeNote, { type: 'setRange', low: 5, high: 5 }]), /exactly one/)
})
