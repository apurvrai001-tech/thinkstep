import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createPhonemizer } from '../../public/nomi-engine/engine-api.mjs'
import { phonemizeKokoro } from '../../lib/voice/kokoro-phonemize.ts'

const data = await readFile(new URL('../../public/nomi-engine/espeak-engine.data', import.meta.url))
const convert = await createPhonemizer(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
const cases = JSON.parse(await readFile(new URL('./accepted-ipa.json', import.meta.url), 'utf8'))
for (const { text, raw, normalized } of cases) {
  assert.deepEqual(convert(text, 'en-us'), raw, `Raw IPA differs: ${text}`)
  assert.equal(await phonemizeKokoro(text, async (part, language) => convert(part, language)), normalized,
    `Kokoro-normalized IPA differs: ${text}`)
}
assert.throws(() => convert('a'.repeat(2001), 'en-us'))
assert.throws(() => convert('hello', 'unsupported'))
assert.throws(() => convert('hello\0world', 'en-us'))
const corrupt = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
new Uint8Array(corrupt)[0] ^= 1
await assert.rejects(createPhonemizer(corrupt), /Invalid engine data/)
console.log(`${cases.length} raw and ${cases.length} normalized IPA comparisons passed; invalid input rejected.`)
