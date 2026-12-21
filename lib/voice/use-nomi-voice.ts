/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { dictationError, preferredEnglishVoice, spokenText } from './browser-voice'
import { cancelKokoro, getKokoroState, getServerKokoroState, kokoroChunks, prepareKokoro, subscribeKokoro } from './kokoro-client'

// Reuse the media element activated by onboarding's user gesture across the
// onboarding/workspace handoff. A new element can lose mobile autoplay permission.
let narrationAudio: HTMLAudioElement | undefined

type VoicePhase = 'idle' | 'audio-starting' | 'speaking' | 'mic-starting' | 'listening' | 'mic-finishing'

const phaseLabel: Record<VoicePhase, string> = {
  idle: '',
  'audio-starting': 'Starting Nomi’s voice…',
  speaking: 'Nomi is speaking.',
  'mic-starting': 'Starting microphone…',
  listening: 'Listening…',
  'mic-finishing': 'Finishing dictation…',
}

export function useNomiVoice(selected = '') {
  const neural = useSyncExternalStore(subscribeKokoro, getKokoroState, getServerKokoroState)
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [notice, setNotice] = useState('')
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const recognitionRef = useRef<NomiSpeechRecognition | null>(null)
  const cancelDiscovery = useRef<(() => void) | null>(null)
  const timeoutRef = useRef<number | null>(null)

  const cancelClip = useRef<(() => void) | null>(null)
  const generation = useRef(0)

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = null
  }, [])

  const release = useCallback(() => {
    generation.current++
    cancelClip.current?.()
    cancelClip.current = null
    clearTimer()
    cancelDiscovery.current?.()
    cancelDiscovery.current = null
    const recognition = recognitionRef.current
    utteranceRef.current = null
    recognitionRef.current = null
    window.speechSynthesis?.cancel()
    if (recognition) {
      try { recognition.abort() } catch { /* The browser already released the recognizer. */ }
    }
  }, [clearTimer])

  const stopPlayback = useCallback(() => {
    release()
    setPhase('idle')
    setNotice('')
  }, [release])
  const stopAll = useCallback(() => {
    stopPlayback()
    cancelKokoro(true)
  }, [stopPlayback])

  useEffect(() => {
    // Warm up browser voice discovery. Read the current voice list at playback time.
    window.speechSynthesis?.getVoices()
    window.addEventListener('pagehide', stopAll)
    return () => {
      window.removeEventListener('pagehide', stopAll)
      release()
    }
  }, [release, stopAll])

  const play = useCallback((text: string, clip?: string | ((signal: AbortSignal) => Promise<Blob>)) => {
    if (!text.trim()) return
    release()
    setPhase('idle')
    setNotice('')
    if (selected === 'bundled' || selected === 'kokoro') {
      const audio = narrationAudio ??= new Audio()
      const controller = new AbortController()
      let url = ''
      cancelClip.current = () => {
        controller.abort()
        audio.onplaying = audio.onended = audio.onerror = null
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
        if (url) URL.revokeObjectURL(url)
      }
      const failed = () => {
        if (controller.signal.aborted) return
        stopAll()
        setNotice('Narration could not play. Try replay or read Nomi’s reply.')
      }
      setPhase('audio-starting')
      audio.onplaying = () => { if (!controller.signal.aborted) setPhase('speaking') }
      const start = async () => {
        async function* sources() {
          if (clip && (selected === 'bundled' || typeof clip === 'string')) {
            yield typeof clip === 'string' ? clip : await clip(controller.signal)
          } else yield* kokoroChunks(text, controller.signal)
        }
        for await (const source of sources()) {
          if (controller.signal.aborted) return
          if (url) { URL.revokeObjectURL(url); url = '' }
          audio.src = typeof source === 'string' ? source : (url = URL.createObjectURL(source))
          await new Promise<void>((resolve, reject) => {
            const abort = () => reject(new DOMException('Cancelled', 'AbortError'))
            const finish = (error?: Error) => {
              clearTimer()
              controller.signal.removeEventListener('abort', abort)
              if (error) reject(error); else resolve()
            }
            controller.signal.addEventListener('abort', abort, { once: true })
            audio.onended = () => { if (!controller.signal.aborted) setPhase('audio-starting'); finish() }
            audio.onerror = () => finish(Error('Playback unavailable'))
            timeoutRef.current = window.setTimeout(() => finish(Error('Playback timeout')), 60000)
            void audio.play().catch(() => finish(Error('Playback unavailable')))
          })
        }
        if (!controller.signal.aborted) stopPlayback()
      }
      void start().catch(failed)
      return
    }
    const synthesis = window.speechSynthesis
    if (!synthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      setNotice('Playback is unavailable in this browser. Read Nomi’s message in the conversation.')
      return
    }

    const started = generation.current
    const failed = () => {
      if (started !== generation.current) return
      stopAll()
      setNotice('Nomi’s voice couldn’t play. Read the conversation or try the voice button again.')
    }

    const speak = (voice: SpeechSynthesisVoice) => {
      const utterance = new SpeechSynthesisUtterance(spokenText(text))
      utterance.voice = voice
      utterance.lang = voice.lang
      utterance.rate = 0.90
      utterance.pitch = 1.05
      utterance.volume = 1
      utterance.onstart = () => {
        if (utteranceRef.current !== utterance) return
        clearTimer()
        setPhase('speaking')
        timeoutRef.current = window.setTimeout(failed, 60_000)
      }
      utterance.onend = () => {
        if (utteranceRef.current !== utterance) return
        utteranceRef.current = null
        clearTimer()
        setPhase('idle')
      }
      utterance.onerror = () => {
        if (utteranceRef.current === utterance) failed()
      }
      utteranceRef.current = utterance
      setPhase('audio-starting')
      timeoutRef.current = window.setTimeout(failed, 8_000)
      if (synthesis.paused) synthesis.resume()
      synthesis.speak(utterance)
    }

    try {
      const ready = preferredEnglishVoice(synthesis.getVoices(), selected)
      if (ready) return speak(ready)

      // Some browsers populate the installed voices after the first user gesture.
      const discover = () => {
        if (started !== generation.current || !cancelDiscovery.current) return
        const voice = preferredEnglishVoice(synthesis.getVoices(), selected)
        if (!voice) return
        cancelDiscovery.current()
        cancelDiscovery.current = null
        clearTimer()
        try { speak(voice) } catch { failed() }
      }
      setPhase('audio-starting')
      synthesis.addEventListener('voiceschanged', discover)
      cancelDiscovery.current = () => synthesis.removeEventListener('voiceschanged', discover)
      timeoutRef.current = window.setTimeout(() => {
        discover()
        if (started !== generation.current || !cancelDiscovery.current) return
        stopAll()
        setNotice('No local English voice is available. Enable an English voice on your device or continue by reading.')
      }, 2500)
    } catch {
      failed()
    }
  }, [selected, clearTimer, stopAll, stopPlayback, release])

  const toggleDictation = (onTranscript: (text: string) => void) => {
    const active = recognitionRef.current
    let started = generation.current
    const finish = (message: string) => {
      if (started !== generation.current) return
      stopAll()
      setNotice(message)
    }
    if (active) {
      if (phase === 'mic-finishing') return
      clearTimer()
      setPhase('mic-finishing')
      timeoutRef.current = window.setTimeout(() => finish(dictationError('timeout')), 3_000)
      try { active.stop() } catch { finish(dictationError('stop')) }
      return
    }

    stopAll()
    started = generation.current
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setNotice('Dictation is unavailable in this browser. You can type your answer.')
      return
    }

    try {
      const recognition = new Recognition()
      let transcript = ''
      recognition.continuous = false
      recognition.interimResults = false
      recognition.lang = 'en-US'
      recognition.onstart = () => {
        if (recognitionRef.current === recognition) {
          setPhase(current => current === 'mic-starting' ? 'listening' : current)
        }
      }
      recognition.onresult = event => {
        if (recognitionRef.current !== recognition) return
        transcript = Array.from(event.results).filter(result => result.isFinal)
          .map(result => result[0]?.transcript ?? '').join(' ').trim()
      }
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return
        recognitionRef.current = null
        clearTimer()
        setPhase('idle')
        if (transcript) onTranscript(transcript)
        setNotice(transcript ? 'Dictation ready.' : dictationError('no-speech'))
      }
      recognition.onerror = event => {
        if (recognitionRef.current === recognition) finish(dictationError(event.error))
      }
      recognitionRef.current = recognition
      setPhase('mic-starting')
      timeoutRef.current = window.setTimeout(() => finish(dictationError('timeout')), 45_000)
      recognition.start()
    } catch (error) {
      finish(dictationError(error instanceof Error ? error.name : 'start'))
    }
  }

  const isDictating = phase === 'mic-starting' || phase === 'listening' || phase === 'mic-finishing'
  return {
    phase, isDictating, isSpeaking: phase === 'speaking', isPlaying: phase === 'audio-starting' || phase === 'speaking',
    status: selected === 'kokoro' && neural.phase === 'loading'
      ? `Preparing Nomi on this device… ${neural.progress}%. You can keep typing.`
      : phaseLabel[phase] || (selected === 'kokoro' && neural.phase === 'deferred'
        ? 'Read Nomi’s reply, or enable on-device voice in settings.' : notice),
    play, stopAll, toggleDictation,
    stopPlayback,
    prepare: () => { if (selected === 'kokoro') void prepareKokoro().catch(() => {}) },
    hasRecognition: () => recognitionRef.current !== null,
  }
}
