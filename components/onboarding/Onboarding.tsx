'use client'

import { useRef, useState } from 'react'
import BrandMark from '@/components/brand/BrandMark'
import { removeGeminiKey } from '@/lib/key-storage'
import { providerHeaders, type CredentialMode } from '@/lib/provider-headers'

type OnboardingProps = {
  startAtKey: boolean
  onComplete: (mode: CredentialMode, key: string, connected: boolean) => void
}

type KeyState = 'idle' | 'testing' | 'valid' | 'error' | 'unavailable'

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

export default function Onboarding({ startAtKey, onComplete }: OnboardingProps) {
  const [step, setStep] = useState(startAtKey ? 2 : 0)
  const [credentialMode, setCredentialMode] = useState<CredentialMode>('default')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [verifiedConnection, setVerifiedConnection] = useState(false)
  const [keyState, setKeyState] = useState<KeyState>('idle')
  const [keyMessage, setKeyMessage] = useState('')
  const [micState, setMicState] = useState<'idle' | 'listening' | 'ready' | 'unavailable'>('idle')
  const [heardText, setHeardText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const validateCredential = async () => {
    const cleaned = apiKey.trim()
    if (credentialMode === 'personal' && cleaned.length < 20) {
      setKeyState('error')
      setKeyMessage('Enter the complete Gemini API key, then try again.')
      setVerifiedConnection(false)
      inputRef.current?.focus()
      return
    }

    setKeyState('testing')
    setKeyMessage(
      credentialMode === 'personal' ? 'Checking your key…' : 'Checking default Gemini connection…',
    )
    removeGeminiKey()

    try {
      const response = await fetch('/api/gemini/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...providerHeaders(credentialMode, cleaned),
        },
        body: '{}',
      })
      const result = (await response.json()) as {
        ok?: boolean
        reasonCode?: string | null
        error?: { message?: string }
      }
      if (result.ok) {
        setVerifiedConnection(true)
        setKeyState('valid')
        setKeyMessage(
          credentialMode === 'personal'
            ? 'Connected. Your key is kept in memory for this session.'
            : 'Connected to the default Gemini provider.',
        )
        window.setTimeout(() => setStep(3), 400)
        return
      }

      setVerifiedConnection(false)
      const reason = result.reasonCode
      if (reason === 'not_configured') {
        setKeyState('unavailable')
        setKeyMessage(
          credentialMode === 'default'
            ? 'The server default Gemini key is not configured. You can switch to your own Gemini key or continue to test during the lesson.'
            : 'No Gemini key was provided. Enter your own key or switch to default Gemini.',
        )
        return
      }
      if (reason === 'provider_unavailable' || reason === 'unsupported_model' || !reason) {
        setKeyState('unavailable')
        setKeyMessage(
          result.error?.message ||
            'Gemini could not be reached right now. You can retry, switch credential mode, or continue and test it during the lesson.',
        )
        return
      }
      setKeyState('error')
      setKeyMessage(
        reason === 'quota'
          ? credentialMode === 'personal'
            ? 'This key has no available quota. Check its limits in Google AI Studio or use the default connection.'
            : 'The default Gemini quota is temporarily exhausted. You can switch to your own Gemini key or continue.'
          : 'Gemini rejected this key. Create a new key or check its API restrictions.',
      )
    } catch {
      setVerifiedConnection(false)
      setKeyState('unavailable')
      setKeyMessage(
        'The connection test is unavailable. You can retry or continue and test the connection during the lesson.',
      )
    }
  }

  const continueWithoutVerification = () => {
    removeGeminiKey()
    setVerifiedConnection(false)
    setStep(3)
  }

  const testMicrophone = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setMicState('unavailable')
      return
    }
    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = false
    recognition.lang = 'en-US'
    recognition.onresult = (event) => {
      setHeardText(event.results[0]?.[0]?.transcript ?? '')
      setMicState('ready')
    }
    recognition.onerror = () => setMicState('unavailable')
    recognition.onend = () => {
      setMicState((current) => (current === 'listening' ? 'idle' : current))
    }
    setMicState('listening')
    recognition.start()
  }

  const hearNomi = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(
      'Hi, I’m Nomi. We’ll think through this one step at a time.',
    )
    utterance.rate = 0.96
    utterance.pitch = 1.03
    window.speechSynthesis.speak(utterance)
  }

  const enterLesson = () => {
    removeGeminiKey()
    const cleaned = credentialMode === 'personal' ? apiKey.trim() : ''
    onComplete(credentialMode, cleaned, verifiedConnection)
  }

  return (
    <main className="min-h-dvh overflow-hidden bg-night-950 p-3 text-cream sm:p-5 lg:p-7">
      <div className="mx-auto flex min-h-[calc(100dvh-1.5rem)] max-w-[1320px] flex-col overflow-hidden rounded-[30px] border border-white/10 bg-night-900 shadow-[0_35px_100px_rgba(0,0,0,.5)] sm:min-h-[calc(100dvh-2.5rem)]">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/8 px-5 sm:px-7">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-8 text-sun" title="Nomi" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.03em]">Nomi</span>
          </div>
          <p className="hidden text-xs text-white/45 sm:block">Think it through.</p>
        </header>

        <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.72fr)]">
          <section className="relative flex min-h-[360px] flex-col justify-between overflow-hidden bg-sun p-7 text-night-950 sm:p-10 lg:min-h-0 lg:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 size-72 rounded-full bg-white/25 blur-2xl"
            />
            <div className="relative z-10 flex items-center justify-between">
              <div className="grid size-16 place-items-center rounded-2xl bg-night-950 text-sun shadow-lg">
                <BrandMark className="size-9" />
              </div>
              <span className="rounded-full border border-night-950/15 bg-night-950/8 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-night-950/70">
                Binary Search · 3 Turns
              </span>
            </div>
            <div className="relative z-10 mt-10 max-w-lg">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-night-950/55">
                Your thinking partner
              </p>
              <p className="font-display text-3xl font-medium leading-[1.02] tracking-[-0.05em] text-balance sm:text-[44px]">
                Nomi listens, then draws the next idea with you.
              </p>
            </div>
          </section>

          <section className="flex min-h-[520px] flex-col justify-center p-6 sm:p-10 lg:p-12">
            <div className="mx-auto w-full max-w-[470px]">
              <div className="mb-8 flex items-center gap-2" aria-label={`Step ${step + 1} of 4`}>
                {[0, 1, 2, 3].map((item) => (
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
                    Speak your reasoning. Nomi responds with one useful question and draws the idea
                    on a shared whiteboard.
                  </p>
                  <div className="mt-8 grid gap-3">
                    {[
                      ['01', 'Speak or type naturally'],
                      ['02', 'Watch the reasoning appear'],
                      ['03', 'Use default Gemini or your own key'],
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
                    onClick={() => setStep(1)}
                    className="mt-8 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
                  >
                    Meet Nomi <ArrowIcon />
                  </button>
                </div>
              )}

              {step === 1 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">A different kind of tutor</p>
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
                      onClick={() => setStep(0)}
                      className="min-h-12 rounded-full border border-white/12 px-5 text-sm font-semibold text-white/65 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun"
                    >
                      Connect Gemini <ArrowIcon />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">Choose your Gemini credential</p>
                  <h1 className="font-display text-[34px] font-medium leading-[1.05] tracking-[-0.045em] text-balance sm:text-[44px]">
                    Default or your own key.
                  </h1>
                  <p className="mt-4 text-sm leading-6 text-white/52">
                    Start immediately with the application&apos;s server-side Gemini connection, or
                    use your own Gemini API key in memory for this session only.
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Gemini credential mode">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={credentialMode === 'default'}
                      onClick={() => {
                        setCredentialMode('default')
                        setKeyState('idle')
                        setKeyMessage('')
                        setVerifiedConnection(false)
                      }}
                      className={`min-h-11 rounded-2xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun ${
                        credentialMode === 'default'
                          ? 'border-sun bg-sun/12 text-sun'
                          : 'border-white/10 bg-white/[0.03] text-white/65 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Use Default Gemini
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={credentialMode === 'personal'}
                      onClick={() => {
                        setCredentialMode('personal')
                        setKeyState('idle')
                        setKeyMessage('')
                        setVerifiedConnection(false)
                      }}
                      className={`min-h-11 rounded-2xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan ${
                        credentialMode === 'personal'
                          ? 'border-cyan bg-cyan/12 text-cyan'
                          : 'border-white/10 bg-white/[0.03] text-white/65 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Use My Own Gemini Key
                    </button>
                  </div>

                  <form
                    className="mt-6"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void validateCredential()
                    }}
                  >
                    {credentialMode === 'personal' ? (
                      <>
                        <label htmlFor="gemini-key" className="text-xs font-semibold text-white/72">
                          Gemini API key
                        </label>
                        <div className="mt-2 flex items-center rounded-2xl border border-white/12 bg-white/[0.045] p-1.5 focus-within:border-cyan/55">
                          <input
                            ref={inputRef}
                            id="gemini-key"
                            name="gemini-key"
                            type={showKey ? 'text' : 'password'}
                            value={apiKey}
                            onChange={(event) => {
                              setApiKey(event.target.value)
                              setKeyState('idle')
                              setKeyMessage('')
                              setVerifiedConnection(false)
                            }}
                            autoComplete="off"
                            spellCheck={false}
                            placeholder="AIza…"
                            className="min-h-11 min-w-0 flex-1 bg-transparent px-3 text-sm text-white placeholder:text-white/22"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKey((visible) => !visible)}
                            className="min-h-10 rounded-xl px-3 text-xs font-semibold text-white/48 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan"
                          >
                            {showKey ? 'Hide' : 'Show'}
                          </button>
                        </div>
                        <p className="mt-3 text-xs leading-5 text-white/48">
                          Kept in browser memory for this tab only—never saved to browser storage or
                          logged.
                        </p>
                        <a
                          href="https://aistudio.google.com/app/apikey"
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex text-xs font-semibold text-cyan underline decoration-cyan/30 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan"
                        >
                          Create a free key in Google AI Studio
                        </a>
                      </>
                    ) : (
                      <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                        <p className="text-xs font-semibold text-white/82">
                          Server-side Gemini connection
                        </p>
                        <p className="mt-1.5 text-xs leading-5 text-white/52">
                          No personal API key needed. Requests stay server-side using the
                          application&apos;s configured Gemini key.
                        </p>
                      </div>
                    )}

                    <div aria-live="polite" className="min-h-11 pt-2">
                      {keyMessage && (
                        <p
                          className={`text-xs leading-5 ${
                            keyState === 'valid'
                              ? 'text-[#7ee2aa]'
                              : keyState === 'error'
                                ? 'text-[#ff9d8f]'
                                : 'text-white/58'
                          }`}
                        >
                          {keyMessage}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={keyState === 'testing'}
                      className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sun px-5 text-sm font-bold text-night-950 transition-colors hover:bg-[#ffe58a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sun disabled:cursor-wait disabled:opacity-60"
                    >
                      {keyState === 'testing'
                        ? 'Testing Connection…'
                        : credentialMode === 'personal'
                          ? 'Test & Use Key'
                          : 'Test Default Gemini'}
                      {keyState !== 'testing' && <ArrowIcon />}
                    </button>

                    {(credentialMode === 'default' ||
                      keyState === 'unavailable' ||
                      (credentialMode === 'personal' && apiKey.trim().length >= 20 && keyState === 'error')) && (
                      <button
                        type="button"
                        onClick={continueWithoutVerification}
                        className="mt-3 min-h-11 w-full rounded-full border border-white/12 text-xs font-semibold text-white/66 hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                      >
                        {credentialMode === 'default'
                          ? 'Continue with Default Gemini'
                          : 'Continue With This Key'}
                      </button>
                    )}
                  </form>
                </div>
              )}

              {step === 3 && (
                <div className="animate-enter">
                  <p className="mb-3 text-xs font-semibold text-cyan">One last check</p>
                  <h1 className="font-display text-[34px] font-medium leading-[1.05] tracking-[-0.045em] text-balance sm:text-[44px]">
                    Say it. See it. Solve it.
                  </h1>
                  <p className="mt-4 text-sm leading-6 text-white/52">
                    Voice is the fastest way to think with Nomi. Typing always remains available.
                  </p>
                  <div className="mt-7 grid gap-3">
                    <button
                      type="button"
                      onClick={testMicrophone}
                      className={`flex min-h-16 items-center gap-4 rounded-[20px] border px-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cyan ${
                        micState === 'listening'
                          ? 'border-cyan/50 bg-cyan/8'
                          : 'border-white/10 bg-white/[0.035] hover:border-white/22'
                      }`}
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-cyan text-night-950">
                        <MicIcon />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold">
                          {micState === 'listening'
                            ? 'Listening…'
                            : micState === 'ready'
                              ? 'Microphone ready'
                              : 'Test Microphone'}
                        </span>
                        <span className="mt-1 block text-xs text-white/42">
                          {heardText ||
                            (micState === 'unavailable'
                              ? 'Voice is unavailable—typing will work normally.'
                              : 'Say “I’m ready to learn.”')}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={hearNomi}
                      className="flex min-h-16 items-center gap-4 rounded-[20px] border border-white/10 bg-white/[0.035] px-4 text-left transition-colors hover:border-white/22 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-sun"
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-sun text-night-950">
                        <BrandMark className="size-5" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold">Hear Nomi</span>
                        <span className="mt-1 block text-xs text-white/42">
                          Check your tutor audio
                        </span>
                      </span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={enterLesson}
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
