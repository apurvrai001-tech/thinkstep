/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
type NomiSpeechRecognitionEvent = {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
}

type NomiSpeechRecognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  start: () => void
  stop: () => void
  abort: () => void
  onstart: (() => void) | null
  onresult: ((event: NomiSpeechRecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
}

interface Window {
  SpeechRecognition?: new () => NomiSpeechRecognition
  webkitSpeechRecognition?: new () => NomiSpeechRecognition
}
