// SPDX-License-Identifier: GPL-3.0-or-later
// Independent worker. Its entire interface is plain text and IPA, with no
// model, tutoring state, shared memory or credentials.
import { createPhonemizer } from './engine-api.mjs'

let connected = false
self.onmessage = async event => {
  if (connected || event.data?.type !== 'connect' || event.ports.length !== 1) return
  connected = true
  const port = event.ports[0]
  try {
    const convert = await createPhonemizer()
    port.onmessage = message => {
      try {
        if (message.data?.type !== 'phonemize') throw Error('Invalid request')
        const ipa = convert(message.data.text, message.data.language)
        port.postMessage({ type: 'phonemes', ipa })
      } catch {
        port.postMessage({ type: 'error' })
      }
    }
    port.postMessage({ type: 'ready' })
  } catch {
    port.postMessage({ type: 'error' })
  }
}
