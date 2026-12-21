/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { spokenText } from './browser-voice'

export const kokoroRevision = '1939ad2a8e416c0acfeecc08a694d14ef25f2231'
export const kokoroModel = 'onnx-community/Kokoro-82M-v1.0-ONNX'
export const kokoroSpeed = 0.90 / 1.05

export function narrationSentences(text: string) {
  const normalized = spokenText(text).replace(/\bNomi\b/g, 'Nohmee')
  const chunks: string[] = []
  for (const sentence of normalized.match(/[^.!?]+[.!?]*/g) ?? []) {
    let chunk = ''
    for (const word of sentence.trim().split(/\s+/)) {
      // Bound phonemizer/model context even for pathological unbroken text.
      for (let i = 0; i < word.length; i += 120) {
        const part = word.slice(i, i + 120)
        if (chunk.length + part.length > 160) { chunks.push(chunk); chunk = '' }
        chunk += (chunk ? ' ' : '') + part
      }
    }
    if (chunk) chunks.push(chunk)
  }
  return chunks
}

// Same interpolation/pitch operation as the accepted offline renderer.
export function pitchNomi(input: Float32Array) {
  const output = new Float32Array(Math.ceil(input.length / 1.05))
  for (let i = 0; i < output.length; i++) {
    const at = i * 1.05, left = Math.floor(at), fraction = at - left
    output[i] = input[left] * (1 - fraction) + input[Math.min(left + 1, input.length - 1)] * fraction
  }
  return output
}

export function pcmWave(samples: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2), view = new DataView(buffer)
  const label = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  label(0, 'RIFF'); view.setUint32(4, buffer.byteLength - 8, true); label(8, 'WAVE'); label(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 24000, true); view.setUint32(28, 48000, true); view.setUint16(32, 2, true)
  view.setUint16(34, 16, true); label(36, 'data'); view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true))
  return buffer
}
