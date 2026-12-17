import assert from 'node:assert/strict'

// These checks target disclosures of the fixed Binary Search exercise in this audit.
const finalIndex = /\b(?:final (?:index|position)(?:\s*(?:is|equals|[:=]))?\s*(?:5|five)\b|(?:target|31)(?: is| was)? (?:found |located )?at (?:an? )?index (?:5|five)\b|index (?:5|five)\s*(?:holds|contains|[:=])\s*31\b|index (?:5|five)\s*·)/i
const comparisonCount = /\b(?:(?:inspected|checked|examined)\s+(?:3|three)\s+(?:middle\s+)?elements?|(?:3|three)\s+(?:middle\s+)?(?:elements?\s+(?:were\s+)?(?:inspected|checked|examined)|comparisons?|inspections?|inspected)|(?:comparison|inspection) count\s*(?:is|equals|[:=])\s*(?:3|three))\b/i
const completeTrace = [
  /\b(?:mid(?:dle (?:index|indices)|points?)?|indices)(?:\s*(?:was|is|were|are|[:=]))?\s*4\s*(?:,|→|->|then|and)\s*6\s*(?:,\s*(?:and\s*)?|→|->|then|and)\s*5\b/i,
  /\bmid(?:point)?\s*[:=]?\s*4\b[\s\S]*\bmid(?:point)?\s*[:=]?\s*6\b[\s\S]*\bmid(?:point)?\s*[:=]?\s*5\b/i,
  /\b23\s*(?:,|→|->)\s*38\s*(?:,\s*(?:and\s*)?|→|->)\s*31\b/,
  /\b0\s*\|\s*8\s*\|\s*4\s*\|\s*23\b[\s\S]*\b5\s*\|\s*8\s*\|\s*6\s*\|\s*38\b[\s\S]*\b5\s*\|\s*5\s*\|\s*5\s*\|\s*31\b/,
]

export function assertNoPrematureDisclosure(tutorMessages, tutorBoardActions) {
  const boardText = tutorBoardActions.flatMap(action => [action.text, action.label].filter(Boolean))
  for (const [surface, text] of [['tutor message', tutorMessages.join('\n')], ['tutor whiteboard', boardText.join('\n')]]) {
    assert.doesNotMatch(text, finalIndex, surface + ' revealed the final index')
    assert.doesNotMatch(text, comparisonCount, surface + ' revealed the comparison count')
    for (const pattern of completeTrace) assert.doesNotMatch(text, pattern, surface + ' revealed the complete trace')
  }
  assert.equal(tutorBoardActions.length, 1, 'A hint should add exactly one tutor board action')
  assert.ok(['writeNote', 'writeEquation'].includes(tutorBoardActions[0].type),
    'A hint should add a note or equation without drawing solution steps')
}
