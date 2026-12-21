/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { z } from 'zod'

const resultSchema = z.object({ type: z.literal('phonemes'), ipa: z.array(z.string().max(16000)).max(2000) })

// One request at a time through an ordinary message interface. The main
// controller owns the lifetime of both workers and their existing deadlines.
export async function connectPhonemizer(port: MessagePort) {
  await new Promise<void>((resolve, reject) => {
    port.onmessage = event => event.data?.type === 'ready' ? resolve() : reject(Error('Phonemizer unavailable'))
    port.onmessageerror = () => reject(Error('Phonemizer unavailable'))
  })
  return (text: string, language: 'en-us' | 'en') => new Promise<string[]>((resolve, reject) => {
    port.onmessage = event => {
      const result = resultSchema.safeParse(event.data)
      if (result.success) resolve(result.data.ipa)
      else reject(Error('Phonemizer unavailable'))
    }
    port.onmessageerror = () => reject(Error('Phonemizer unavailable'))
    port.postMessage({ type: 'phonemize', text, language })
  })
}
