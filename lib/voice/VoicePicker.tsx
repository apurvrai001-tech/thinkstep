'use client'

import { useEffect, useState } from 'react'
import { englishVoices } from './browser-voice'

export type VoiceChoice = { demo?: boolean; selected: string; onSelect: (value: string) => void }

export function VoicePicker({ selected, onSelect, demo }: VoiceChoice) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    const update = () => setVoices(englishVoices(synth.getVoices()))
    update()
    synth.addEventListener?.('voiceschanged', update)
    return () => synth.removeEventListener?.('voiceschanged', update)
  }, [])
  const current = voices.find(v => (v.voiceURI || v.name) === selected) ?? voices[0]
  return <label className="grid gap-2 text-sm">Nomi’s voice
    <select aria-label="Nomi’s voice" className="w-full rounded-lg bg-night-800 p-2 text-cream" value={selected} onChange={event => onSelect(event.target.value)}>
      {demo && <option value="bundled">Nomi · bundled neural voice</option>}
      <option value="">Automatic{voices[0] ? ' · ' + voices[0].name : ''}</option>
      {voices.map(v => <option key={v.voiceURI || v.name} value={v.voiceURI || v.name}>{v.name} ({v.lang})</option>)}
    </select>
    {selected !== 'bundled' && current && !/natural|enhanced|premium|neural/i.test(current.name + ' ' + current.voiceURI) &&
      <span className="text-xs text-white/70">This device voice has no enhanced-quality label. Preview another voice if it sounds robotic. On Mac, you can download an Enhanced English voice in Accessibility settings, then reopen the browser.</span>}
  </label>
}
