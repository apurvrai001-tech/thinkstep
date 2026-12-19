import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const origin = 'http://127.0.0.1:3199'
const browser = await chromium.launch({ args: ['--mute-audio'] })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'no-preference' })
  const remote = []
  const errors = []
  await context.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue()
    remote.push('external request blocked')
    return route.abort()
  })
  const page = await context.newPage()
  page.on('pageerror', () => errors.push('browser error'))
  await page.addInitScript(() => {
    const NativeAudio = window.Audio
    window.fixtureAudio = []
    window.Audio = class extends NativeAudio {
      constructor(...args) { super(...args); window.fixtureAudio.push(this) }
    }
  })
  let terminalOriginal, terminalRendered, originalRequest
  // Reproduce the live deterministic reply shape using the existing authorized
  // fixture. The fixture server retains its canonical reply for replay checks.
  await page.route(origin + '/api/tutor/submit', async route => {
    const response = await route.fetch()
    const body = await response.json()
    if (body.response?.action.kind === 'worked_solution') {
      terminalOriginal = body
      originalRequest = route.request()
      terminalRendered = { ...body, guidance: body.response.action.summary.explanation }
      return route.fulfill({ response, json: terminalRendered })
    }
    return route.fulfill({ response })
  })
  async function post(name, click) {
    const pending = page.waitForResponse(r => r.url() === origin + '/api/tutor/' + name && r.request().method() === 'POST')
    await click()
    const response = await pending
    assert.equal(response.status(), 200)
    return response
  }
  await page.goto(origin)
  for (const name of ['Meet Nomi', 'Check audio']) await page.getByRole('button', { name, exact: true }).click()
  const started = await (await post('start', () => page.getByRole('button', { name: 'Start Lesson', exact: true }).click())).json()
  const input = page.getByRole('textbox', { name: 'Your reasoning' })
  const inkReplay = page.getByRole('button', { name: 'Replay Nomi’s ink', exact: true })
  await expect(input).toBeEnabled()
  for (const text of ['I am confused about which boundary changes.', 'I still do not understand which boundary moves.']) {
    await input.fill(text)
    await post('submit', () => page.getByRole('button', { name: 'Send This Reasoning', exact: true }).click())
    await expect(input).toHaveValue('')
    await expect(inkReplay).toBeEnabled({ timeout: 30000 })
  }
  const beforeBoard = await page.getByRole('region', { name: 'Whiteboard pages' }).locator('canvas[aria-hidden=true]').evaluate(c => c.toDataURL())
  await post('submit', () => page.getByRole('button', { name: 'Show solution', exact: true }).click())
  assert.equal(terminalOriginal.response.workedSolutionAuthorized, true)
  assert.equal(terminalOriginal.response.hintsUsed, 2)
  const guidance = terminalRendered.guidance
  await expect(page.getByText(guidance, { exact: true })).toHaveCount(2)
  const scoped = page.locator('p[data-message-role="tutor"]').filter({ hasText: guidance })
  await expect(scoped).toHaveCount(1)
  await expect(scoped).toBeVisible()
  await expect(page.getByText('Worked Solution', { exact: true })).toBeVisible()
  const table = page.getByRole('table')
  await expect(table.locator('tbody tr')).toHaveCount(3)
  const trace = await table.locator('tbody tr').evaluateAll(rows => rows.map(row =>
    Array.from(row.querySelectorAll('td')).map(cell => cell.textContent.trim())))
  assert.deepEqual(trace, [
    ['1', '0', '8', '4', '23', 'Set low = 5'],
    ['2', '5', '8', '6', '38', 'Set high = 5'],
    ['3', '5', '5', '5', '31', 'Target found'],
  ])
  await expect(page.getByText('Final index 5 · 3 middle elements inspected', { exact: true })).toBeVisible()
  await expect(inkReplay).toBeEnabled({ timeout: 30000 })
  const afterBoard = await page.getByRole('region', { name: 'Whiteboard pages' }).locator('canvas[aria-hidden=true]').evaluate(c => c.toDataURL())
  assert.notEqual(beforeBoard, afterBoard)
  const replay = await page.request.post(origin + '/api/tutor/submit', {
    headers: { origin, 'content-type': 'application/json', authorization: (await originalRequest.allHeaders()).authorization },
    data: originalRequest.postData(),
  })
  assert.equal(replay.status(), 200)
  assert.deepEqual(await replay.json(), terminalOriginal)
  const reset = await (await post('start', () => page.getByRole('button', { name: 'Start New Run', exact: true }).click())).json()
  assert.notEqual(reset.sessionId, started.sessionId)
  assert.deepEqual(reset.response, { status: 'active', submissionCount: 0, hintsUsed: 0, clarificationUsed: false,
    remainingSubmissions: 3, remainingHints: 2, workedSolutionAuthorized: false, summaryRequired: false })
  await expect(input).toBeEnabled()
  await expect(input).toHaveValue('')
  await expect(page.getByRole('table')).toHaveCount(0)
  await expect(page.getByText('Worked Solution', { exact: true })).toHaveCount(0)
  await expect(page.locator('[data-message-role=learner]')).toHaveCount(0)
  assert.equal(await page.evaluate(() => window.fixtureAudio.every(a => a.paused)), true)
  const replayAfterReset = await page.request.post(origin + '/api/tutor/submit', {
    headers: { origin, 'content-type': 'application/json', authorization: (await originalRequest.allHeaders()).authorization },
    data: originalRequest.postData(),
  })
  assert.deepEqual(await replayAfterReset.json(), terminalOriginal)
  assert.deepEqual(remote, [])
  assert.deepEqual(errors, [])
  console.log('PASS fixture-only: duplicate locator reproduced (2), scoped tutor locator (1), 3-row solution/table/result, animated whiteboard completion, exact server replay, reset/new counters/cleared UI/audio stopped, old replay unchanged, zero external requests')
} finally { await browser.close() }
