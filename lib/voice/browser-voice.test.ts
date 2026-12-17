import { it, expect } from 'vitest'
import { preferredEnglishVoice, spokenText } from './browser-voice'

it('prefers a familiar local voice and honours a clear local alternative', () => {
  const voices = ['Albert', 'Ava Enhanced', 'Daniel', 'Remote Natural'].map(name =>
    ({ name, voiceURI: name, lang: 'en-US', default: name === 'Albert', localService: name !== 'Remote Natural' }) as SpeechSynthesisVoice)
  expect(preferredEnglishVoice(voices)?.name).toBe('Ava Enhanced')
  expect(preferredEnglishVoice(voices, 'Daniel')?.name).toBe('Daniel')
  expect(preferredEnglishVoice([voices[0], voices[3]])).toBeUndefined()
})

it('reads the notation used by the lesson aloud', () => {
  expect(spokenText('mid = floor((low + high) / 2)')).toBe('middle index equals the average of low and high, rounded down')
  expect(spokenText('array[mid] >= 31')).toBe('the value at the middle index greater than or equal to 31')
})
