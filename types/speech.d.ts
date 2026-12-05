type NomiSpeechRecognitionEvent = {
  results: ArrayLike<{ 0: { transcript: string } }>
}

type NomiSpeechRecognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  start: () => void
  stop: () => void
  onresult: ((event: NomiSpeechRecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}

interface Window {
  SpeechRecognition?: new () => NomiSpeechRecognition
  webkitSpeechRecognition?: new () => NomiSpeechRecognition
}
