import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch()
const origin = process.env.THINKSTEP_SCROLL_URL || 'http://localhost:3301'
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 1024, height: 540 }, { width: 720, height: 450 }, { width: 390, height: 844 }]) {
    if (process.env.THINKSTEP_SCROLL_MOBILE_ONLY === '1' && viewport.width !== 390) continue
    const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' })
    const page = await context.newPage()
    try {
      if (viewport.width === 390) await page.addInitScript(() => {
        const viewport = new EventTarget()
        Object.assign(viewport, { height: 844, offsetTop: 0, scale: 1 })
        Object.defineProperty(window, 'visualViewport', { value: viewport })
      })
      await page.goto(origin)
      for (const name of ['Meet Nomi', 'Check audio', 'Start Lesson']) await page.getByRole('button', { name }).click()
      const input = page.getByRole('textbox', { name: 'Your reasoning' })
      if (viewport.width < 1024) await page.getByRole('button', { name: 'Open conversation' }).click()
      await expect(input).toBeEnabled({ timeout: 15000 })
      // Preserve normal narration and animations. Pause speech only for this
      // history layout exercise to make its height measurements reproducible.
      await page.getByRole('button', { name: 'Tutor voice', exact: true }).click()
      const thread = page.locator('[aria-live="polite"]').filter({ has: page.locator('[data-message-role]') })
      const bottomGap = () => thread.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)
      const geometry = () => page.evaluate(() => {
        const r = el => { const b = el.getBoundingClientRect(); return [b.top,b.bottom,b.width] }
        return { header:r(document.querySelector('header')), board:r(document.querySelector('[aria-label="Whiteboard pages"]')), composer:r(document.querySelector('textarea')), page:document.documentElement.scrollHeight }
      })
      const baseline = await geometry()
      if (viewport.width >= 1024) assert.ok(baseline.composer[1] <= viewport.height)
      if (viewport.width === 390) {
        await page.evaluate(() => {
          window.visualViewport.height = 380
          window.visualViewport.dispatchEvent(new Event('resize'))
        })
        await expect.poll(() => input.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThan(380)
        await page.evaluate(() => {
          window.visualViewport.height = 844
          window.visualViewport.dispatchEvent(new Event('resize'))
        })
      }
      const submit = async message => {
        await expect(input).toBeEnabled({ timeout: 15000 })
        await input.fill(message)
        const reply = page.waitForResponse(r => r.url().endsWith('/api/mock/submit') && r.request().method() === 'POST')
        await page.getByRole('button', { name: 'Send This Reasoning' }).click()
        const result = await (await reply).json()
        await expect(page.getByText(result.guidance, { exact: true })).toBeVisible()
        const replay = page.getByRole('button', { name: 'Replay Nomi’s ink' })
        await expect(replay).toBeDisabled()
        await expect(replay).toBeEnabled({ timeout: 15000 })
        await expect(input).toBeEnabled()
      }
      await submit('I am confused. ' + 'My thinking about binary search is unclear. '.repeat(55))
      await expect.poll(bottomGap).toBeLessThan(2)
      const after = await geometry()
      if (viewport.width >= 1024) {
        assert.ok(after.page <= viewport.height + 1, JSON.stringify(after))
        assert.deepEqual(after.header, baseline.header)
        assert.deepEqual(after.board, baseline.board)
        assert.ok(after.composer[1] <= viewport.height)
      }
      await thread.evaluate(el => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll')) })
      await submit('I still do not understand the midpoint. ' + 'I need to think through this step again. '.repeat(45))
      assert.equal(await thread.evaluate(el => el.scrollTop), 0, 'manual scrollback is preserved')
      await thread.evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')) })
      await expect.poll(bottomGap).toBeLessThan(2)

      if (viewport.width === 1024 && viewport.height === 540) {
        const response = page.waitForResponse(r => r.url().endsWith('/api/mock/submit'))
        await page.getByRole('button', { name: 'Show solution', exact: true }).click()
        assert.equal((await (await response).json()).response.workedSolutionAuthorized, true)
        await expect(page.getByRole('button', { name: 'Replay Nomi’s ink' })).toBeEnabled({ timeout: 30000 })
        const board = page.getByRole('region', { name: 'Whiteboard pages' })
        assert.ok(await board.evaluate(el => el.scrollHeight > el.clientHeight))
        await board.evaluate(el => { el.scrollTop = 30 })
        assert.equal(await board.evaluate(el => el.scrollTop), 30)
      }

      if (viewport.width === 390) {
        // Browser resize covers the keyboard's reduced viewport. A separate
        // visualViewport fixture exercises iOS-style overlay keyboard geometry.
        await page.evaluate(() => {
          window.visualViewport.height = 390
          window.visualViewport.dispatchEvent(new Event('resize'))
        })
        await page.setViewportSize({ width: 390, height: 390 })
        await input.focus()
        await expect.poll(() => input.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThan(390)
        await page.setViewportSize(viewport)
        await page.evaluate(() => {
          window.visualViewport.height = 844
          window.visualViewport.dispatchEvent(new Event('resize'))
        })
      }
      await page.getByRole('button', { name: 'Open settings' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Start New Run' }).click()
      await expect(input).toHaveValue('')
      await expect(input).toBeEnabled({ timeout: 15000 })
      await expect.poll(bottomGap).toBeLessThan(2)
      assert.equal(await page.locator('[data-message-role="learner"]').count(), 0)
      console.log('PASS viewport', viewport.width, viewport.height, 'bounded history, follow, scrollback, animation and reset')
    } finally { await context.close() }
  }
} finally { await browser.close() }
