import { createHash, createDecipheriv } from 'node:crypto'
import { deepStrictEqual, ok } from 'node:assert/strict'

// Isolated publisher/rotation verifier. Plaintext and keys stay in the caller.
export function verifySolutionEnvelope({ exerciseId, values, target, keyVersion, key, nonce, ciphertext }) {
  ok(values.length >= 1 && values.length <= 256 &&
    values.every((value, i) => Number.isInteger(value) && (i === 0 || value >= values[i - 1])) &&
    values.includes(target), 'Invalid Binary Search exercise')
  ok(key.length === 32 && nonce.length === 12 && ciphertext.length >= 16, 'Invalid AES-256-GCM envelope')
  const decipher = createDecipheriv('aes-256-gcm', key, nonce)
  decipher.setAAD(solutionAad(exerciseId, values, target, keyVersion))
  decipher.setAuthTag(ciphertext.subarray(-16))
  const solution = JSON.parse(Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]).toString('utf8'))

  const trace = []
  let low = 0
  let high = values.length - 1
  while (low <= high) {
    const mid = Math.floor((low + high) / 2)
    const value = values[mid]
    const decision = value === target ? 'found' : value < target ? 'move_low' : 'move_high'
    trace.push({ low, high, mid, value, decision })
    if (decision === 'found') {
      const canonical = { trace, index: mid, inspectedElements: trace.length }
      deepStrictEqual(solution, canonical, 'Solution does not match the canonical trace')
      return createHash('sha256').update(JSON.stringify(canonical)).digest()
    }
    if (decision === 'move_low') low = mid + 1
    else high = mid - 1
  }
  throw new Error('Target was absent')
}

export function solutionAad(exerciseId, values, target, keyVersion) {
  return Buffer.from(JSON.stringify(['thinkstep-solution-v1', String(exerciseId), values, target, keyVersion]))
}
