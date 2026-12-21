/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { englishVoices } from './browser-voice'
import { getKokoroState, getServerKokoroState, prepareKokoro, subscribeKokoro } from './kokoro-client'

export type VoiceChoice = { demo?: boolean; enabled?: boolean; selected: string; onSelect: (value: string) => void }

export function VoicePicker({ selected, onSelect, demo, enabled = true }: VoiceChoice) {
  const neural = useSyncExternalStore(subscribeKokoro, getKokoroState, getServerKokoroState)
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
  return <div className="grid gap-2 text-sm"><label htmlFor="nomi-voice-choice">Nomi’s voice</label>
    <select id="nomi-voice-choice" aria-label="Nomi’s voice" className="w-full rounded-lg bg-night-800 p-2 text-cream" value={selected} onChange={event => {
      onSelect(event.target.value)
      if (event.target.value === 'kokoro' && enabled) void prepareKokoro().catch(() => {})
    }}>
      {demo && <option value="bundled">Nomi · bundled neural voice</option>}
      <option value="kokoro">Nomi · on-device neural voice</option>
      <option value="">Automatic{voices[0] ? ' · ' + voices[0].name : ''}</option>
      {voices.map(v => <option key={v.voiceURI || v.name} value={v.voiceURI || v.name}>{v.name} ({v.lang})</option>)}
    </select>
    {selected === 'kokoro' && <span role="status" className="text-xs text-white/70">
      {neural.phase === 'loading' ? `Preparing Nomi on this device… ${neural.progress}% (~93 MB model plus runtime files; caching when available)`
        : neural.phase === 'error' ? 'On-device voice is unavailable. You can keep reading and typing.'
          : neural.phase === 'deferred' ? 'This device does not report its memory. On-device voice uses substantial memory and downloads about 93 MB plus runtime files. You can continue by reading.'
          : neural.phase === 'ready' ? 'Nomi’s on-device voice is ready.'
            : neural.phase === 'synthesizing' ? 'Preparing Nomi’s next sentence… You can keep typing.'
              : 'Nomi runs on this device. The first preparation downloads about 93 MB.'}
    </span>}
    {selected === 'kokoro' && enabled && (neural.phase === 'deferred' || neural.phase === 'error') &&
      <button type="button" className="text-sm text-cyan" onClick={() => void prepareKokoro(true).catch(() => {})}>{neural.phase === 'deferred' ? 'Enable on-device voice' : 'Retry on-device voice'}</button>}
    {selected === 'kokoro' && <a className="text-xs text-cyan underline" href="/nomi-engine/NOTICE.html" target="_blank" rel="noopener noreferrer">Voice engine licenses and source</a>}
    {!['bundled', 'kokoro'].includes(selected) && current && !/natural|enhanced|premium|neural/i.test(current.name + ' ' + current.voiceURI) &&
      <span className="text-xs text-white/70">This device voice has no enhanced-quality label. Preview another voice if it sounds robotic. On Mac, you can download an Enhanced English voice in Accessibility settings, then reopen the browser.</span>}
  </div>
}
