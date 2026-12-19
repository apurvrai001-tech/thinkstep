import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] })
try {
  for (const mobile of [false, true]) for (const muted of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.addInitScript(() => {
      window.narrationCalls = []
      window.narrationElements = new Set()
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        if (this instanceof HTMLAudioElement) { window.narrationCalls.push(this.src); window.narrationElements.add(this); window.testAudio = this }
        return play.call(this)
      }
    })
    let release
    const held = new Promise(resolve => { release = resolve })
    await page.route('**/api/tutor/start', async route => { await held; await route.continue() })
    await page.goto('http://127.0.0.1:3199')
    const activate = locator => mobile ? locator.tap() : locator.click()
    for (const name of ['Meet Nomi', 'Check audio', 'Start Lesson']) await activate(page.getByRole('button', { name, exact: true }))
    const voice = page.getByRole('button', { name: 'Tutor voice', exact: true })
    if (muted) await activate(voice)
    release()
    await expect(page.getByRole('textbox', { name: 'Your reasoning' })).toBeEnabled()
    const initialCount = () => page.evaluate(() => window.narrationCalls.filter(url => url.endsWith('/lesson.mp3')).length)
    if (!muted) {
      await expect.poll(initialCount).toBe(1)
      await expect.poll(() => page.evaluate(() => window.testAudio.currentTime > 0 && !window.testAudio.paused)).toBe(true)
      assert.equal(await page.evaluate(() => window.narrationElements.size), 1, 'onboarding and lesson reuse the unlocked element')
      await activate(voice)
    }
    assert.equal(await initialCount(), muted ? 0 : 1)
    await activate(voice)
    await expect.poll(initialCount).toBe(muted ? 1 : 2)
    if (mobile) await activate(page.getByRole('button', { name: 'Open conversation' }))
    const input = page.getByRole('textbox', { name: 'Your reasoning' })
    await input.fill("I'm lost")
    const response = page.waitForResponse(r => r.url().endsWith('/api/tutor/submit'))
    await activate(page.getByRole('button', { name: 'Send This Reasoning' }))
    assert.equal((await response).status(), 200)
    await expect.poll(() => page.evaluate(() => window.narrationCalls.some(url => url.startsWith('blob:')))).toBe(true)
    await activate(page.getByRole('button', { name: 'Open settings', exact: true }))
    const calls = await page.evaluate(() => window.narrationCalls.length)
    await activate(page.getByRole('button', { name: 'Start New Run', exact: true }))
    await expect.poll(() => page.evaluate(() => window.testAudio.paused)).toBe(true)
    await expect(page.getByRole('textbox', { name: 'Your reasoning' })).toBeEnabled()
    assert.equal(await page.evaluate(() => window.narrationCalls.length), calls, 'reset cancels without queued replay')
    console.log(`PASS ${mobile ? 'mobile touch' : 'desktop'} ${muted ? 'muted initialization' : 'enabled initialization'}: initial/toggle/reply/reset, real media time and one reused element`)
    await context.close()
  }
} finally { await browser.close() }
