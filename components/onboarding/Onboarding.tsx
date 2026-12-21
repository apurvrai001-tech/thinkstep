/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
'use client'

import { useState } from 'react'
import NomiPortrait from '@/components/brand/NomiPortrait'
import BrandMark from '@/components/brand/BrandMark'
import { VoicePicker, type VoiceChoice } from '@/lib/voice/VoicePicker'
import { useNomiVoice } from '@/lib/voice/use-nomi-voice'

type OnboardingProps = { liveAvailable?: boolean; voiceChoice: VoiceChoice; demo?: boolean; onComplete: () => void }

const ArrowIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none">
    <path
      d="M5 12h14m-5-5 5 5-5 5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

const MicIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none">
    <rect x="8" y="3" width="8" height="12" rx="4" stroke="currentColor" strokeWidth="1.8" />
    <path
      d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
)

export default function Onboarding({ onComplete, demo = false, voiceChoice, liveAvailable = false }: OnboardingProps) {
  const [step, setStep] = useState(0)
  const [heardText, setHeardText] = useState('')
  const steps = demo ? [0, 1, 3] : [0, 1, 2, 3]
  const voice = useNomiVoice(voiceChoice.selected)

  const testMicrophone = () => {
    if (!voice.isDictating) setHeardText('')
    voice.toggleDictation(setHeardText)
  }

  const hearNomi = () => {
    if (voice.isPlaying) voice.stopAll()
    else voice.play('Hi, I’m Nomi. Ready to give it a try? We’ll figure it out together, one step at a time.', '/nomi-audio/preview.mp3')
  }

  return (
    <main className="min-h-dvh overflow-hidden bg-night-950 p-3 text-cream sm:p-5 lg:p-7">
      <div className="mx-auto flex min-h-[calc(100dvh-1.5rem)] max-w-[1320px] flex-col overflow-hidden rounded-[30px] border border-white/10 bg-night-900 shadow-[0_35px_100px_rgba(0,0,0,.5)] sm:min-h-[calc(100dvh-2.5rem)]">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/8 px-5 sm:px-7">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-8 text-sun" title="Nomi" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.03em]">Nomi</span>
          </div>
          {demo ? <span className="rounded-full bg-cyan px-3 py-1.5 text-xs font-bold text-night-950">Mock Demo</span>
            : <p className="hidden text-xs text-white/45 sm:block">Think it through.</p>}
        </header>

        <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.72fr)]">
          <section className="relative flex min-h-[360px] flex-col justify-between overflow-hidden bg-sun p-7 text-night-950 sm:p-10 lg:min-h-0 lg:p-12">
            <div
              className="pointer-events-none absolute inset-0 origin-top scale-[0.88] sm:max-lg:[&>img]:object-[50%_54%]"
              style={{
                maskImage: 'linear-gradient(to right, transparent, black 12%, black 88%, transparent), linear-gradient(to bottom, transparent, rgb(0 0 0 / 0.65) 5%, black 13%, black 52%, transparent 97%)',
                maskComposite: 'intersect',
              }}
            >
              <NomiPortrait sizes="(max-width: 1023px) 100vw, 58vw" />
            </div>
            <div className="relative z-10 flex items-center justify-between">
              <div className="grid size-16 place-items-center rounded-2xl bg-night-950 text-sun shadow-lg">
                <BrandMark className="size-9" />
              </div>
              <span className="rounded-full border border-night-950/15 bg-sun/95 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-night-950/80">
                Binary Search · 3 Turns
              </span>
            </div>
            <div className="relative z-10 mt-10 max-w-lg">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-night-950/75">
                Your thinking partner
              </p>
              <p className="font-display text-3xl font-medium leading-[1.02] tracking-[-0.05em] text-balance sm:text-[44px]">
                Nomi listens, then draws the next idea with you.
              </p>
            </div>
          </section>

          <section className="flex min-h-[520px] flex-col justify-center p-6 sm:p-10 lg:p-12">
            <div className="mx-auto w-full max-w-[470px]">
              <div className="mb-8 flex items-center gap-2" aria-label={`Step ${steps.indexOf(step) + 1} of ${steps.length}`}>
                {steps.map((item) => (
                  <span
                    key={item}
                    className={`h-1.5 rounded-full transition-[width,background-color] ${
                      item === step
                        ? 'w-8 bg-sun'
                        : item < step
                          ? 'w-4 bg-white/35'
                          : 'w-4 bg-white/10'
                    }`}
                  />
                ))}
              </div>

              {step === 0 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">Welcome to Nomi</p>
                  <h1 className="font-display text-[38px] font-medium leading-[1.03] tracking-[-0.05em] text-balance sm:text-[50px]">
                    Learn by thinking out loud.
                  </h1>
                  <p className="mt-5 max-w-md text-[15px] leading-7 text-white/55">
                    {demo ? 'Practice one Binary Search lesson with scripted feedback. Type a trace, ask about a step, or tell Nomi where you feel stuck.'
                      : 'Speak your reasoning. Nomi responds with one useful question and draws the idea on a shared whiteboard.'}
                  </p>
                  <div className="mt-8 grid gap-3">
                    {[
                      ['01', demo ? 'Type your reasoning' : 'Speak or type naturally'],
                      ['02', 'Watch the reasoning appear'],
                      ['03', demo ? 'Listen with an optional device voice' : 'Use the default Gemini connection'],
                    ].map(([number, label]) => (
                      <div
                        key={number}
                        className="flex items-center gap-4 rounded-2xl bg-white/[0.045] px-4 py-3.5"
                      >
                        <span className="font-display text-xs text-sun">{number}</span>
                        <span className="text-sm text-white/78">{label}</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => { voice.play('Hi, I’m Nomi. Let’s explore binary search together.', '/nomi-audio/welcome.mp3'); voice.prepare(); setStep(1) }}
                    className="mt-8 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
                  >
                    Meet Nomi <ArrowIcon />
                  </button>
                  {demo && liveAvailable && <a href="/live" className="mt-3 block rounded-full border border-white/15 px-5 py-3 text-center text-sm text-cyan focus-visible:outline">Live Tutor</a>}
                </div>
              )}

              {step === 1 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">A different kind of tutor</p>
                  {voice.isPlaying && <button type="button" onClick={voice.stopAll} className="mb-3 text-sm text-cyan">Stop playback</button>}
                  <h1 className="font-display text-[34px] font-medium leading-[1.05] tracking-[-0.045em] text-balance sm:text-[44px]">
                    A marker, a question, then your turn.
                  </h1>
                  <div className="mt-7 overflow-hidden rounded-[24px] border border-white/8 bg-[#11120f]">
                    <div className="border-b border-white/8 p-5">
                      <div className="mb-4 flex items-center gap-2 text-xs text-white/45">
                        <span className="size-2 animate-pulse rounded-full bg-cyan" />
                        You explain your first step
                      </div>
                      <div className="flex h-10 items-center gap-1">
                        {[10, 18, 27, 15, 32, 22, 12, 28, 17, 8, 20, 13].map((height, index) => (
                          <span
                            key={`${height}-${index}`}
                            className="w-1 rounded-full bg-cyan/70"
                            style={{ height }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="bg-paper p-5 text-ink">
                      <p className="font-hand text-xl text-blue-600">mid = (low + high) ÷ 2</p>
                      <div className="mt-4 h-1.5 w-3/4 rounded-full bg-blue-600/15">
                        <div className="h-full w-1/2 rounded-full bg-blue-600" />
                      </div>
                    </div>
                    <p className="p-5 text-sm leading-6 text-white/66">
                      Nomi teaches with at most 2 hints across 3 attempts—enough help to move, never
                      enough to take over.
                    </p>
                  </div>
                  <div className="mt-8 flex gap-3">
                    <button
                      type="button"
                      onClick={() => { voice.stopAll(); setStep(0) }}
                      className="min-h-12 rounded-full border border-white/12 px-5 text-sm font-semibold text-white/65 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => { voice.stopPlayback(); setStep(demo ? 3 : 2) }}
                      className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
                    >
                      {demo ? 'Check audio' : 'Connect Gemini'} <ArrowIcon />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">Gemini connection</p>
                  <h1 className="font-display text-[34px] font-medium leading-[1.05] tracking-[-0.045em] text-balance sm:text-[44px]">
                    Use Default Gemini
                  </h1>
                  <div className="mt-6 rounded-[20px] border border-white/8 bg-white/[0.035] p-4">
                    <p className="text-sm font-semibold text-white/82">Server-side Gemini connection</p>
                    <p className="mt-2 text-xs leading-5 text-white/58">
                      The lesson uses the application’s configured Gemini connection.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
                  >
                    Continue with Default Gemini <ArrowIcon />
                  </button>
                </div>
              )}

              {step === 3 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">One last check</p>
                  <h1 className="font-display text-[34px] font-medium leading-[1.05] tracking-[-0.045em] text-balance sm:text-[44px]">
                    Say it. See it. Solve it.
                  </h1>
                  <p className="mt-4 text-sm leading-6 text-white/52">
                    {demo ? 'Preview Nomi’s bundled narration or select an installed English voice. Tutor voice reads each reply. You can turn it off in the lesson. You can also read and type throughout.'
                      : 'Try Nomi’s voice or dictate a few words. Your browser handles dictation, and you can always type instead.'}
                  </p>
                  <div className="mt-7 grid gap-3">
                    <VoicePicker demo={demo} selected={voiceChoice.selected} onSelect={value => { voice.stopAll(); voiceChoice.onSelect(value) }} />
                    {!demo && <button
                      type="button"
                      onClick={testMicrophone}
                      disabled={voice.phase === 'mic-finishing'}
                      className={`flex min-h-16 items-center gap-4 rounded-[20px] border px-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cyan ${
                        voice.isDictating
                          ? 'border-cyan/50 bg-cyan/8'
                          : 'border-white/10 bg-white/[0.035] hover:border-white/22'
                      }`}
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-cyan text-night-950">
                        <MicIcon />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold">
                          {voice.isDictating
                            ? 'Stop dictation'
                            : 'Test Microphone'}
                        </span>
                        <span className="mt-1 block text-xs text-white/42">
                          Say “I’m ready to learn.”
                        </span>
                      </span>
                    </button>}
                    <button
                      type="button"
                      onClick={hearNomi}
                      className="flex min-h-16 items-center gap-4 rounded-[20px] border border-white/10 bg-white/[0.035] px-4 text-left transition-colors hover:border-white/22 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-sun"
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-sun text-night-950">
                        <BrandMark className="size-5" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold">{voice.isPlaying ? 'Stop playback' : 'Hear Nomi'}</span>
                        <span className="mt-1 block text-xs text-white/42">
                          Check your tutor audio
                        </span>
                      </span>
                    </button>
                  </div>
                  <p role="status" className="mt-2 text-xs leading-5 text-white/72">
                    {voice.status}{heardText && ` You said “${heardText}”.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => { voice.stopPlayback(); onComplete() }}
                    className="mt-8 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
                  >
                    Start Lesson <ArrowIcon />
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
