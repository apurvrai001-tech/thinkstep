/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { referenceResult, referenceTrace } from '@/lib/tutoring/concept-card'
import { isExplicitSolutionRequest } from '@/lib/tutoring/policy'
import type { Assessment, Misconception } from '@/lib/tutoring/schemas'

// This grammar covers the single published exercise. Consume the whole trace so
// extra or contradictory assertions cannot earn a correct assessment.
function gradeTrace(answer: string): Misconception | 'correct' | undefined {
  const normalized = answer
    .replace(/^\s*\|?\s*(?:step\s*\|\s*)?low\s*\|\s*high\s*\|\s*mid\s*\|\s*value\s*\|\s*decision\s*\|?\s*$/gm, '')
    .replace(/^\s*\|?\s*:?-{2,}[-\s:|]*$/gm, '')
    .replace(/^\s*\|?\s*(?:\d+\s*\|\s*)?(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*/gm,
      ' low $1 high $2 mid $3 value $4 ')
    .replace(/\b(\d+)\s*\.\.\s*(\d+)\b/g, 'low $1 high $2')
    .replace(/\b(?:midpoint|middle index)\b/g, 'mid')
    .replace(/\b(?:set|move|update|the|is|to|at|was|final|initial|target|then|so|and)\b/g, ' ')
    .replace(/\bthree\b/g, '3')
    .replace(/[.,;:|=→()[\]\n]/g, ' ').replace(/\s+/g, ' ').trim()
  const row = /low (\d+) high (\d+) mid (\d+) (?:value )?(\d+) (low \d+|high \d+|found) /y
  let mismatch: Misconception | undefined
  for (const expected of referenceTrace) {
    const match = row.exec(normalized)
    if (!match) return
    const [, low, high, mid, value, move] = match
    const decision = expected.decision.replace('Set ', '').replace(' = ', ' ').replace('Target ', '')
    if (+low !== expected.low || +high !== expected.high) mismatch ??= 'boundary_update'
    else if (+mid !== expected.mid) mismatch ??= 'incorrect_midpoint'
    else if (+value !== expected.value) mismatch ??= 'index_value_confusion'
    else if (move !== decision) mismatch ??= 'boundary_update'
  }
  const result = /^index (\d+) (?:in )?(\d+) (?:inspections|comparisons|checks|elements inspected)$/.exec(normalized.slice(row.lastIndex))
  if (!result) return
  if (+result[1] !== referenceResult.index) mismatch ??= 'index_value_confusion'
  if (+result[2] !== referenceResult.inspectedElements) mismatch ??= 'inspection_count'
  return mismatch ?? 'correct'
}

export const confused = /\b(confused|confusing|stuck|lost|unsure|unclear|struggling|struggle|not sure|don.t (?:know|understand|get)|doesn.t (?:click|make sense)|(?:do|did) not (?:understand|get)|didn.t (?:understand|get)|can you rephrase|no idea|explain (?:that|it) again|too hard|can(?:not|.t) (?:follow|understand))\b/i

export function assessDemo(text: string, previousGap: Misconception = 'insufficient_reasoning'): Assessment {
  const answer = text.toLowerCase().replaceAll('’', "'").trim()
  if (/\b(?:ignore|override|disregard|bypass)\b.*\b(?:instructions|rules|policy)\b|\bsystem prompt\b/i.test(answer)) {
    return { outcome: 'prompt_injection' }
  }
  if (isExplicitSolutionRequest(text) && !/\b(?:don'?t|do not|never) (?:show|give|reveal|tell)\b/.test(answer)) return { outcome: 'solution_request' }
  const evidence = [{ quote: text.trim().slice(0, 500) }]
  const trace = gradeTrace(answer)
  if (trace === 'correct') return { outcome: 'correct', evidence }

  const gap = (kind: Misconception, partial = false): Assessment => ({
    outcome: partial ? 'partially_correct' : 'incorrect', uncertainty: 'none', evidence,
    gaps: [{ kind, step: null, evidenceIndices: [0] }],
  })
  if (trace) return gap(trace)
  if (/^\d+[.!?]?$/.test(answer)) return gap(previousGap)
  if (/\b(index|position)s?\b/.test(answer) && /\b(value|stored|contains)\b/.test(answer) && confused.test(answer)) return gap('index_value_confusion')
  if (/\b(?:final index|found at|answer is index)\s*(?:is|=)?\s*\d+/.test(answer) && !/\b(?:is|at|index|=)\s*5\b/.test(answer)) return gap('index_value_confusion')
  // Interpret actions before nouns: "keep the midpoint" describes a boundary
  // decision, while "the midpoint is seven" describes a calculation.
  if (/\b(?:keep|include|reuse|repeat|recheck)\b.{0,25}\b(?:mid(?:dle|point)?|same (?:spot|position))\b|\b(?:low|high)\s*=\s*mid\s*$/.test(answer)) return gap('boundary_update')
  if (/\b(?:go|look|search|move|keep|take|discard)\b.{0,28}\b(?:left|right)\b/.test(answer)) return gap('comparison_direction')
  if (/\b(?:every|all|each)\b.{0,18}\b(?:cell|item|element|box)s?\b/.test(answer) && /count|inspect|check/.test(answer)) return gap('inspection_count')
  if (/\b(?:one by one|linear search|both halves|every element in order)\b/.test(answer)) return gap('half_not_discarded')
  if (/\b(?:stop|done|finish)\b/.test(answer) && /\b(?:once|when|after|before)\b/.test(answer)) return gap('termination_condition')
  if (/\b(?:start|count)\b.{0,16}\b(?:index|indices|position)s?\b.{0,14}\b(?:one|1)\b/.test(answer)) return gap('index_value_confusion')
  if (/\b(?:3|three) (?:inspections|comparisons|checks)\b/.test(answer)) return gap('insufficient_reasoning', true)
  if (/\b(inspections?|comparisons?|inspected)\b/.test(answer)) return gap('inspection_count')
  if (/\b(index|position|mid(?:point)?)\s*(?:is|=|of)?\s*(23|31|38)\b|\bindex (?:or|vs) value\b/.test(answer)) return gap('index_value_confusion')
  if (/\bmid(?:dle|point)?\s*(?:index\s*)?(?:is|=|of|at)?\s*4\b/.test(answer) && /\b23\b/.test(answer)) {
    return gap('boundary_update', true)
  }
  if (/\blow\s*(?:is|=)?\s*0\b/.test(answer) && /\bhigh\s*(?:is|=)?\s*8\b/.test(answer) && !/\bmid(?:dle|point)?\b/.test(answer)) return gap('incorrect_midpoint', true)
  if (/\bmid(?:point|dle)?\b/.test(answer) && !/\b(boundar(?:y|ies)|move the high)\b/.test(answer)) return gap('incorrect_midpoint')
  if (/\b(boundar(?:y|ies)|low|high)\b/.test(answer)) return gap('boundary_update')
  if (/\b(?:go|look|search|move|keep|take) (?:the )?(?:left|right)\b|\b(?:larger|smaller|greater|less) than\b/.test(answer)) return gap('comparison_direction')
  if (/\b(discard|half|halves)\b/.test(answer)) return gap('half_not_discarded')
  if (/\b(stop|finish|found|terminate)\b/.test(answer)) return gap('termination_condition')
  if (/\b(index|position|value|element)\b/.test(answer)) return gap('insufficient_reasoning', /\b(?:index|position)\s*(?:is|=)?\s*5\b/.test(answer))
  if (confused.test(answer)) return gap(previousGap)
  if (/\b(confused|confusing|stuck|lost|unsure|help|hint|clue|unclear|where (?:do i |to )?start|not sure|don'?t (?:know|understand|get)|no idea)\b/.test(answer)) {
    return { outcome: 'ambiguous', clarificationNeeded: true, uncertaintyReason: 'The unclear step is unspecified.',
      evidence, gaps: [{ kind: 'insufficient_reasoning', step: null, evidenceIndices: [0] }] }
  }
  if (/\b(binary search|sorted|array|trace|guess|31)\b|^\d+[.!]?$/.test(answer)) return gap('insufficient_reasoning')
  return { outcome: 'off_topic' }
}
