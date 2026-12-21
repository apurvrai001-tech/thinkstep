/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
const characterVoice = /\b(?:albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|kathy|organ|superstar|eddy|flo|fred|grandma|grandpa|ralph|reed|rocko|sandy|shelley|trinoids|whisper|wobble|zarvox|novelty)\b/i
const familiarVoice = /\b(?:samantha|ava|serena|aria|jenny|karen|moira|allison|susan|tessa|veena|victoria|zoe|fiona|zira|salli|joanna)\b/i

export function englishVoices(voices: readonly SpeechSynthesisVoice[]) {
  const score = (voice: SpeechSynthesisVoice) =>
    Number(/natural|enhanced|premium|neural/i.test(voice.name + ' ' + voice.voiceURI)) * 16
    + Number(familiarVoice.test(voice.name)) * 8 + Number(/\bKaren\b/i.test(voice.name)) * 2 + Number(voice.default)
  return voices.filter(v => v.localService && /^en(?:[-_]|$)/i.test(v.lang) && !characterVoice.test(v.name))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
}

export function preferredEnglishVoice(voices: readonly SpeechSynthesisVoice[], selected = '') {
  const options = englishVoices(voices)
  return options.find(v => (v.voiceURI || v.name) === selected) ?? options[0]
}

export function spokenText(text: string) {
  return text.replace(/floor\(\(low\s*\+\s*high\)\s*\/\s*2\)/gi, 'the average of low and high, rounded down')
    .replace(/array\[mid\]/gi, 'the value at the middle index')
    .replace(/low\/high/gi, 'low and high').replace(/\bmid\b/gi, 'middle index')
    .replace(/(\d)\.\.(\d)/g, '$1 through $2')
    .replace(/>=|≥/g, ' greater than or equal to ').replace(/<=|≤/g, ' less than or equal to ')
    .replace(/=+/g, ' equals ').replace(/>/g, ' greater than ').replace(/</g, ' less than ')
    .replace(/\+/g, ' plus ').replace(/(?<=\w)\s*[-−]\s*(?=\d)/g, ' minus ')
    .replace(/[÷/]/g, ' divided by ').replace(/→/g, ' then ').replace(/\s+/g, ' ').trim()
}

export function dictationError(code: string) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access was blocked. Check your browser permissions or type your answer.'
    case 'audio-capture':
    case 'NotFoundError':
      return 'No microphone was available. Connect one or type your answer.'
    case 'no-speech':
      return 'No speech was detected. Try again or type your answer.'
    default:
      return 'Dictation couldn’t finish. Try again or type your answer.'
  }
}
