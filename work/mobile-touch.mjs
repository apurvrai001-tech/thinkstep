import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const origin = process.env.THINKSTEP_TOUCH_URL || 'http://localhost:3301'
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' })
  const page = await context.newPage()
  const errors = [], external = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external.push(request.url()) })
  await page.addInitScript(() => {
    const viewport = new EventTarget()
    Object.assign(viewport, { height: 844, scale: 1, offsetTop: 0 })
    Object.defineProperty(window, 'visualViewport', { value: viewport })
    const AudioElement = window.Audio
    window.Audio = class extends AudioElement {
      constructor() { super(); window.lastNomiAudio = this }
    }
    window.fingerEvents = []
    document.addEventListener('pointerdown', event => {
      if (event.target instanceof HTMLCanvasElement) window.fingerEvents.push(event.pointerType)
    }, true)
  })
  const cdp = await context.newCDPSession(page)
  const gesture = async (start, end) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
    for (let step = 1; step <= 8; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
        x: start.x + (end.x - start.x) * step / 8, y: start.y + (end.y - start.y) * step / 8,
      }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const post = path => page.waitForResponse(response => response.url() === origin + path && response.request().method() === 'POST')
  await page.goto(origin)
  const environment = await page.evaluate(() => ({ secure: isSecureContext, randomUUID: typeof crypto.randomUUID }))
  for (const name of ['Meet Nomi', 'Check audio', 'Start Lesson', 'Open conversation']) await page.getByRole('button', { name }).tap()
  const input = page.getByRole('textbox', { name: 'Your reasoning' })
  await expect(input).toBeEnabled({ timeout: 15000 })
  await input.tap()
  await input.fill('I am confused about the middle index')
  await page.evaluate(() => {
    window.visualViewport.height = 380
    window.visualViewport.dispatchEvent(new Event('resize'))
  })
  const send = page.getByRole('button', { name: 'Send This Reasoning' })
  await expect(send).toBeInViewport()
  assert.equal(await send.evaluate(el => {
    const r = el.getBoundingClientRect()
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
  }), true, 'The keyboard-adjusted Send button owns the tap target')
  const turnResponse = post('/api/mock/submit')
  const audioResponse = post('/api/mock/audio')
  await send.tap()
  const turn = await (await turnResponse).json()
  assert.equal(turn.response.action.kind, 'hint')
  assert.equal(turn.response.workedSolutionAuthorized, false)
  await expect(page.getByText(turn.guidance, { exact: true })).toBeVisible()
  assert.equal((await audioResponse).status(), 200)
  await expect.poll(() => page.evaluate(() => window.lastNomiAudio?.currentTime ?? 0)).toBeGreaterThan(0)
  const replay = page.getByRole('button', { name: 'Replay Nomi’s ink' })
  await expect(replay).toBeDisabled()
  await expect(replay).toBeEnabled({ timeout: 15000 })
  await page.evaluate(() => {
    window.visualViewport.height = 844
    window.visualViewport.dispatchEvent(new Event('resize'))
  })
  const solutionResponse = post('/api/mock/submit')
  await page.getByRole('button', { name: 'Show solution', exact: true }).tap()
  const solution = await (await solutionResponse).json()
  assert.equal(solution.response.workedSolutionAuthorized, true)
  await expect(page.getByText('Worked Solution', { exact: true })).toBeVisible()
  await expect(page.getByText(/Final index 5/)).toBeVisible()
  await expect(replay).toBeDisabled()
  await expect(replay).toBeEnabled({ timeout: 30000 })
  const history = page.locator('[aria-live="polite"]').filter({ has: page.locator('[data-message-role]') })
  const historyBounds = await history.boundingBox()
  const from = { x: historyBounds.x + historyBounds.width / 2, y: historyBounds.y + 25 }
  const beforeScroll = await history.evaluate(el => el.scrollTop)
  await gesture(from, { ...from, y: from.y + Math.min(150, historyBounds.height - 50) })
  await expect.poll(() => history.evaluate(el => el.scrollTop)).toBeLessThan(beforeScroll)

  await page.getByRole('region', { name: 'Conversation' }).getByRole('button', { name: 'Close', exact: true }).tap()
  const pages = page.getByRole('region', { name: 'Whiteboard pages' })
  await pages.scrollIntoViewIfNeeded()
  await pages.evaluate(el => { el.scrollTop = 0 })
  const bounds = await pages.boundingBox()
  const point = { x: bounds.x + 35, y: Math.max(bounds.y + 45, 50) }
  const canvas = page.getByLabel(/^Interactive whiteboard/)
  assert.equal(await canvas.evaluate(el => getComputedStyle(el).touchAction), 'none')
  const pixels = () => canvas.evaluate(el => el.toDataURL())
  const blank = await pixels()
  const boardScroll = await pages.evaluate(el => el.scrollTop)
  await gesture(point, { x: point.x + 100, y: point.y + 75 })
  await expect(page.getByRole('button', { name: 'Undo last stroke' })).toBeEnabled()
  assert.notEqual(await pixels(), blank)
  assert.equal(await pages.evaluate(el => el.scrollTop), boardScroll, 'Drawing owns its gesture')
  assert.ok((await page.evaluate(() => window.fingerEvents)).includes('touch'))
  await page.getByRole('button', { name: 'Undo last stroke' }).tap()
  assert.equal(await pixels(), blank)
  await page.getByRole('button', { name: 'Redo stroke' }).tap()
  assert.notEqual(await pixels(), blank)
  await page.getByRole('button', { name: 'Scroll whiteboard' }).tap()
  assert.equal(await canvas.evaluate(el => getComputedStyle(el).pointerEvents), 'none')
  await gesture({ x: point.x, y: point.y + 190 }, { x: point.x, y: point.y + 20 })
  await expect.poll(() => pages.evaluate(el => el.scrollTop)).toBeGreaterThan(boardScroll)
  await page.getByRole('button', { name: 'Use marker' }).tap()
  await page.getByRole('button', { name: 'Open settings' }).tap()
  const reset = post('/api/mock/start')
  await page.getByRole('dialog').getByRole('button', { name: 'Start New Run' }).tap()
  assert.equal((await reset).status(), 200)
  assert.deepEqual(await page.evaluate(() => [window.lastNomiAudio.paused, window.lastNomiAudio.hasAttribute('src')]), [true, false])
  await expect(page.getByRole('button', { name: 'Undo last stroke' })).toBeDisabled()
  await page.getByRole('button', { name: 'Open conversation' }).tap()
  await expect(input).toHaveValue('')
  await expect(page.getByText('Worked Solution', { exact: true })).toHaveCount(0)
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('PASS touch-enabled mobile', environment, 'tap submission, authorized solution, touch ink/undo/redo, board/history gestures, audio and reset')
  await context.close()

  const desktop = await browser.newPage({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' })
  await desktop.goto(origin)
  for (const name of ['Meet Nomi', 'Check audio', 'Start Lesson']) await desktop.getByRole('button', { name }).click()
  const ink = desktop.getByLabel(/^Interactive whiteboard/)
  const r = await ink.boundingBox()
  const undo = desktop.getByRole('button', { name: 'Undo last stroke' })
  await desktop.mouse.move(r.x + 35, r.y + 40)
  await desktop.mouse.down()
  await desktop.mouse.move(r.x + 105, r.y + 100, { steps: 8 })
  await desktop.mouse.up()
  await expect(undo).toBeEnabled()
  console.log('PASS desktop pointer drawing at 1024px')
} finally { await browser.close() }
