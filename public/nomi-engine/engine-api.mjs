// SPDX-License-Identifier: GPL-3.0-or-later
// Standalone English text-to-IPA interface for the pinned eSpeak NG build.
import createModule from './espeak-engine.mjs'

export async function createPhonemizer(data) {
  // The reconstructed package is byte-for-byte equal to the accepted one.
  if (!data) {
    const response = await fetch(new URL('./espeak-engine.data', import.meta.url), { credentials: 'omit' })
    if (!response.ok) throw Error('Engine data unavailable')
    data = await response.arrayBuffer()
  }
  if (!(data instanceof ArrayBuffer) || data.byteLength !== 890802) throw Error('Invalid engine data')
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== '6262621f3f8267fb61ef41fe7af75b8fe7e2315d6c9092afd29d7629bb21a60b') throw Error('Invalid engine data')
  const engine = await createModule({
    locateFile: filename => new URL(filename, import.meta.url).href,
    // Supplying bytes also permits independent use from Node without an HTTP server.
    getPreloadedPackage: () => data,
    print: () => {}, printErr: () => {},
  })
  const initialize = engine.cwrap('nomi_init', 'number', [])
  const convert = engine.cwrap('nomi_phonemes', 'number', ['string', 'string'])
  if (initialize() <= 0) throw Error('Engine unavailable')
  return (text, language = 'en-us') => {
    if (typeof text !== 'string' || text.length > 2000 || text.includes('\0') || !['en-us', 'en'].includes(language)) {
      throw Error('Invalid phoneme request')
    }
    try {
      if (convert(text, language) !== 0) throw Error('Phoneme conversion failed')
      const ipa = engine.FS.readFile('/nomi-phonemes.txt', { encoding: 'utf8' })
      if (ipa.length > 16000) throw Error('Phoneme output too large')
      return ipa.split('\n').filter(line => line.length > 0)
    } finally {
      try { engine.FS.unlink('/nomi-phonemes.txt') } catch { /* No output was created. */ }
    }
  }
}
