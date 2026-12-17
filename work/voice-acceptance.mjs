import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium, expect } from '@playwright/test'

const base = 'http://127.0.0.1:3201'
const browser = await chromium.launch()
const guidance = 'Which boundary should change after your comparison, and which should stay?'

async function mockTutor(page) {
  const submissions = []
  await page.route(base + '/api/tutor/start', route => route.fulfill({ json: {
    apiVersion: 2, sessionId: randomUUID(), capability: 'v1.voice.' + 'a'.repeat(43), version: 0,
    exercise: { values: [3, 8, 12, 17, 23, 31, 38, 42, 56], target: 31, prompt: 'Find 31 with binary search.' },
    response: { status: 'active', submissionCount: 0, hintsUsed: 0, clarificationUsed: false,
      remainingSubmissions: 3, remainingHints: 2, workedSolutionAuthorized: false, summaryRequired: false },
  } }))
  await page.route(base + '/api/tutor/submit', route => {
    submissions.push(route.request().postDataJSON().submission)
    return route.fulfill({ json: {
      apiVersion: 2, version: 1, guidance,
      response: { action: { kind: 'hint', level: 1, gap: 'boundary_update' }, status: 'active',
        submissionCount: 1, hintsUsed: 1, clarificationUsed: false, remainingSubmissions: 2,
        remainingHints: 1, workedSolutionAuthorized: false, summaryRequired: false },
      boardActions: [{ type: 'writeNote', text: 'Move low or high past mid', anchor: 'bottom-center', color: 'blue' }],
      source: { assessment: 'rule_based', guidance: 'rule_based', fallback: false },
    } })
  })
  return submissions
}

async function onboarding(page) {
  await page.goto(base)
  for (const name of [/Meet Nomi/, /Connect Gemini/, /Continue with Default Gemini/]) {
    await page.getByRole('button', { name }).click()
  }
}

function stubVoice() {
  const state = window.voiceFixture = {
    played: [], playback: null, microphone: null, speechCancels: 0, micAborts: 0, overlap: 0, mode: 'normal',
  }
  const voices = [
    { name: 'Remote Natural', lang: 'en-US', localService: false, default: false },
    { name: 'Default English', lang: 'en-US', localService: true, default: true },
    { name: 'Nomi Fixture Enhanced', lang: 'en-GB', localService: true, default: false },
  ]
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => voices,
    speak(utterance) {
      if (state.playback || state.microphone) state.overlap++
      state.playback = utterance
      state.played.push({ text: utterance.text, voice: utterance.voice.name })
      if (state.mode !== 'queued') queueMicrotask(() => utterance.onstart?.())
    },
    cancel() {
      const utterance = state.playback
      state.cancelled = utterance ?? state.cancelled
      state.speechCancels++
      state.playback = null
      utterance?.onerror?.({ error: 'canceled' })
    },
  } })
  window.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text }
  }
  window.SpeechRecognition = class {
    start() {
      if (state.mode === 'denied') throw new DOMException('Test permission denied', 'NotAllowedError')
      if (state.playback || state.microphone) state.overlap++
      state.microphone = this
      queueMicrotask(() => this.onstart?.())
    }
    stop() {
      state.microphone = null
      this.onresult?.({ results: [{ isFinal: true, 0: { transcript: 'I move low.' } }] })
      this.onend?.()
    }
    abort() {
      state.micAborts++
      state.microphone = null
      queueMicrotask(() => {
        this.onresult?.({ results: [{ isFinal: true, 0: { transcript: 'Late stale result.' } }] })
        this.onend?.()
      })
    }
  }
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1024, height: 800 }, reducedMotion: 'reduce' })
  try {
    const page = await desktop.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(stubVoice)
    const submissions = await mockTutor(page)
    await onboarding(page)
    const status = () => page.getByRole('status').filter({ hasText: /Nomi|Dictation|Listening|Microphone/ })
    const testMic = page.getByRole('button', { name: /Test Microphone/ })
    await page.evaluate(() => { window.voiceFixture.mode = 'denied' })
    await testMic.click()
    await expect(status()).toHaveText(/Microphone access was blocked/)
    await expect(testMic).toBeEnabled()
    await page.evaluate(() => { window.voiceFixture.mode = 'normal' })
    await page.getByLabel('Nomi’s voice').selectOption('Default English')
    await page.getByRole('button', { name: /Hear Nomi/ }).click()
    await expect(status()).toHaveText(/Nomi is speaking/)
    await page.getByRole('button', { name: 'Start Lesson' }).click()

    const draft = page.getByRole('textbox', { name: 'Your reasoning' })
    const sound = page.getByRole('button', { name: 'Tutor voice' })
    const settings = page.getByRole('button', { name: 'Open settings' })
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await expect(draft).toBeEnabled()
    assert.ok(await page.locator('#conversation-panel').evaluate(panel =>
      panel.getBoundingClientRect().right <= panel.closest('main').firstElementChild.getBoundingClientRect().right))
    await expect(sound).toHaveAttribute('aria-pressed', 'true')
    assert.deepEqual(await page.evaluate(() => [window.voiceFixture.played.length, window.voiceFixture.playback]), [2, null])
    await sound.click()
    await sound.focus()
    await page.keyboard.press('Enter')
    await expect(sound).toHaveAttribute('aria-pressed', 'true')
    await expect(status()).toHaveText(/Nomi is speaking/)
    assert.equal(await page.evaluate(() => window.voiceFixture.played.at(-1).voice), 'Default English')
    assert.deepEqual(await page.evaluate(() => {
      const { rate, pitch, volume } = window.voiceFixture.playback
      return [rate, pitch, volume]
    }), [0.9, 1.05, 1])

    await draft.fill('My first step.')
    await page.getByRole('button', { name: 'Interrupt Nomi and dictate' }).click()
    await expect(status()).toHaveText('Listening…')
    await draft.press('Enter')
    await expect(page.getByRole('button', { name: 'Send This Reasoning' })).toBeDisabled()
    assert.equal(submissions.length, 0)
    await page.getByRole('button', { name: 'Stop dictation' }).click()
    await expect(draft).toHaveValue('My first step. I move low.')
    await draft.fill('My edited answer moves low.')
    await draft.dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })
    assert.equal(submissions.length, 0)
    await draft.press('Enter')
    await expect(page.getByText(guidance, { exact: true })).toBeVisible()
    await expect(status()).toHaveText(/Nomi is speaking/)
    assert.deepEqual(submissions, [{ kind: 'message', text: 'My edited answer moves low.' }])
    assert.equal(await page.evaluate(() => window.voiceFixture.played.at(-1).text), guidance)

    await settings.click()
    await dialog.getByRole('button', { name: 'Start New Run' }).click()
    await expect(draft).toBeEnabled()
    assert.equal(await page.evaluate(() => window.voiceFixture.playback), null)
    await page.evaluate(() => { window.voiceFixture.mode = 'queued' })
    await settings.click()
    await dialog.getByRole('button', { name: 'Preview voice' }).click()
    await expect(dialog.getByRole('status')).toHaveText(/Starting Nomi/)
    await dialog.getByRole('button', { name: 'Start New Run' }).click()
    await expect(draft).toBeEnabled()
    await page.evaluate(() => {
      window.voiceFixture.cancelled.onstart()
      window.voiceFixture.cancelled.onend()
      window.voiceFixture.mode = 'normal'
    })
    assert.equal(await page.evaluate(() => window.voiceFixture.playback), null)
    await expect(status()).toHaveCount(0)
    await page.getByRole('button', { name: 'Dictate your answer' }).click()
    await settings.click()
    await dialog.getByRole('button', { name: 'Start New Run' }).click()
    await expect(draft).toBeEnabled()
    await expect(draft).toHaveValue('')

    await page.getByRole('button', { name: 'Dictate your answer' }).click()
    await page.evaluate(() => window.voiceFixture.microphone.onerror({ error: 'not-allowed' }))
    await expect(status()).toHaveText(/Microphone access was blocked/)
    await page.getByRole('button', { name: 'Dictate your answer' }).click()
    await settings.click()
    await dialog.getByRole('button', { name: 'Replay Onboarding' }).click()
    await expect(page.getByRole('button', { name: /Meet Nomi/ })).toBeVisible()
    const result = await page.evaluate(() => {
      const { micAborts, speechCancels, overlap, microphone } = window.voiceFixture
      return { micAborts, speechCancels, overlap, microphone }
    })
    assert.ok(result.micAborts >= 3 && result.speechCancels >= 3)
    assert.equal(result.overlap, 0)
    assert.equal(result.microphone, null)
    assert.deepEqual(errors, [])
    console.log('PASS desktop 1024 px · local preferred voice selection, default-on playback and voice selection, editable dictation, permission handling, reset and exit cleanup')
  } finally {
    await desktop.close()
  }

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  try {
    const page = await mobile.newPage()
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: undefined })
      window.SpeechRecognition = undefined
      window.webkitSpeechRecognition = undefined
    })
    const submissions = await mockTutor(page)
    await onboarding(page)
    await page.getByRole('button', { name: /Hear Nomi/ }).click()
    await expect(page.getByText(/Playback is unavailable/)).toBeVisible()
    await page.getByRole('button', { name: /Test Microphone/ }).click()
    await expect(page.getByText(/Dictation is unavailable/)).toBeVisible()
    await page.getByRole('button', { name: 'Start Lesson' }).click()
    await page.getByRole('button', { name: 'Open conversation' }).click()
    await page.getByRole('button', { name: 'Dictate your answer' }).tap()
    await expect(page.getByText(/Dictation is unavailable/)).toBeInViewport()
    await page.getByRole('textbox', { name: 'Your reasoning' }).fill('Typed on mobile.')
    await page.getByRole('button', { name: 'Send This Reasoning' }).tap()
    await expect(page.getByText(guidance, { exact: true })).toBeVisible()
    assert.deepEqual(submissions, [{ kind: 'message', text: 'Typed on mobile.' }])
    console.log('PASS mobile 390 px · unsupported voice states, touch controls and typed submission')
  } finally {
    await mobile.close()
  }
} finally {
  await browser.close()
}
