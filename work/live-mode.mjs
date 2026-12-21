import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium, expect } from '@playwright/test'

const origin = process.env.THINKSTEP_MODE_TEST_URL || 'http://localhost:3303'
const enabled = process.env.THINKSTEP_MODE_TEST_ENABLED === '1'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin)
  await expect(page.getByRole('link', { name: 'Live Tutor', exact: true })).toHaveCount(enabled ? 1 : 0)
  if (!enabled) {
    assert.equal((await page.goto(origin + '/live')).status(), 404)
    const result = await page.request.post(origin + '/api/tutor/start', { headers: { Origin: origin }, data: { apiVersion: 2 } })
    assert.equal(result.status(), 503)
    await page.goto(origin)
    for (const name of ['Meet Nomi', 'Check audio', 'Start Lesson']) await page.getByRole('button', { name }).click()
    await expect(page.getByRole('textbox', { name: 'Your reasoning' })).toBeEnabled()
    console.log('PASS default disabled gate · live entry absent, route unavailable, live API rejected, mock session works')
  } else {
    const calls = []
    await page.addInitScript(() => {
      // This case verifies an explicitly chosen device voice. Real neural
      // default/cancellation checks live in unified-voice-*.py.
      window.Worker = undefined
      window.liveSpeech = { texts: [], active: null }
      const voice = { name: 'Samantha', voiceURI: 'synthetic-local', lang: 'en-US', localService: true, default: true }
      Object.defineProperty(window, 'speechSynthesis', { value: {
        getVoices: () => [voice], addEventListener() {}, removeEventListener() {},
        speak(utterance) { window.liveSpeech.active = utterance; window.liveSpeech.texts.push(utterance.text); utterance.onstart?.() },
        cancel() { window.liveSpeech.active = null },
      } })
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    })
    const guidance = 'Which boundary should change after your comparison, and which should stay?'
    await page.route(origin + '/api/tutor/start', route => {
      calls.push('start')
      return route.fulfill({ json: {
        apiVersion: 2, sessionId: randomUUID(), capability: 'v1.synthetic.' + 'a'.repeat(43), version: 0,
        exercise: { values: [3,8,12,17,23,31,38,42,56], target: 31, prompt: 'Trace the binary search.' },
        response: { status: 'active', submissionCount: 0, hintsUsed: 0, clarificationUsed: false,
          remainingSubmissions: 3, remainingHints: 2, workedSolutionAuthorized: false, summaryRequired: false },
      } })
    })
    await page.route(origin + '/api/tutor/submit', route => {
      calls.push('submit')
      return route.fulfill({ json: {
        apiVersion: 2, version: 1, guidance,
        response: { action: { kind: 'hint', level: 1, gap: 'boundary_update' }, status: 'active',
          submissionCount: 1, hintsUsed: 1, clarificationUsed: false, remainingSubmissions: 2, remainingHints: 1,
          workedSolutionAuthorized: false, summaryRequired: false },
        boardActions: [{ type: 'writeNote', text: 'Move low or high past mid', anchor: 'bottom-center', color: 'blue' }],
        source: { assessment: 'gemini', guidance: 'gemini', fallback: false },
      } })
    })
    const forbidden = []
    page.on('request', request => {
      if (/\/api\/mock|\/api\/tutor\/audio/.test(request.url())) forbidden.push(request.url())
    })
    await page.goto(origin + '/live')
    for (const name of [/Meet Nomi/, /Connect Gemini/, /Continue with Default Gemini/]) await page.getByRole('button', { name }).click()
    await page.getByLabel('Nomi’s voice').selectOption('synthetic-local')
    await page.getByRole('button', { name: /Start Lesson/ }).click()
    const input = page.getByRole('textbox', { name: 'Your reasoning' })
    await expect(input).toBeEnabled()
    await input.fill('Synthetic learner reasoning moves the wrong boundary.')
    await page.getByRole('button', { name: 'Send This Reasoning' }).click()
    await expect(page.getByText(guidance, { exact: true })).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.liveSpeech.texts.at(-1))).toBe(guidance)
    await page.getByRole('button', { name: 'Open settings' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Start New Run' }).click()
    await expect(input).toHaveValue('')
    await expect(input).toBeEnabled()
    assert.equal(await page.evaluate(() => window.liveSpeech.active), null)
    assert.deepEqual(calls, ['start','submit','start'])
    assert.deepEqual(forbidden, [])
    // Direct requests still reject the unconfigured real backend.
    const result = await page.request.post(origin + '/api/tutor/start', { headers: { Origin: origin }, data: { apiVersion: 2 } })
    assert.equal(result.status(), 503)
    console.log('PASS synthetic live learner flow · validated reply, browser speech, no mock narration/requests, reset, unconfigured backend rejected')
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
