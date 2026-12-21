import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { kokoroSpeed, narrationSentences, pcmWave, pitchNomi } from './kokoro-audio'

it('preserves accepted speed/pitch processing, PCM format and spoken notation', () => {
  expect(kokoroSpeed).toBe(0.90 / 1.05)
  const input = Float32Array.from([0, 1, 0, -1])
  expect(pitchNomi(input)[1]).toBeCloseTo(0.95)
  const wave = new DataView(pcmWave(input))
  expect(wave.getUint32(24, true)).toBe(24000)
  expect(wave.getUint16(22, true)).toBe(1)
  expect(narrationSentences('Nomi: mid = floor((low + high) / 2).')).toEqual(['Nohmee: middle index equals the average of low and high, rounded down.'])
  expect(narrationSentences('a'.repeat(1500)).every(chunk => chunk.length <= 160)).toBe(true)
})

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage?: (event: { data: unknown }) => void
  onerror?: () => void
  messages: unknown[] = []
  terminated = false
  constructor() { FakeWorker.instances.push(this) }
  postMessage(message: unknown) { this.messages.push(message) }
  terminate() { this.terminated = true }
  emit(data: unknown) { this.onmessage?.({ data }) }
}
beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers(); FakeWorker.instances = []
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('MessageChannel', class { port1 = {}; port2 = {} })
  vi.stubGlobal('window', { setTimeout, clearTimeout })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('is lazy, coalesces preparation, and does not reload an idle model on reset', async () => {
  const api = await import('./kokoro-client')
  expect(FakeWorker.instances).toHaveLength(0)
  const prepared = api.prepareKokoro()
  expect(api.prepareKokoro()).toBe(prepared)
  const worker = FakeWorker.instances[0]
  worker.emit({ type: 'ready', loadMs: 1, downloadedBytes: 1, cacheHits: 0 })
  await prepared
  api.cancelKokoro()
  expect(worker.terminated).toBe(false)
  await api.prepareKokoro()
  expect(FakeWorker.instances).toHaveLength(2)
})

it('avoids model downloads on devices reporting at most two GB memory', async () => {
  vi.stubGlobal('navigator', { deviceMemory: 2 })
  const api = await import('./kokoro-client')
  await expect(api.prepareKokoro()).rejects.toThrow('unavailable')
  expect(FakeWorker.instances).toHaveLength(0)
  expect(api.getKokoroState().phase).toBe('error')
  await expect(api.prepareKokoro(true)).rejects.toThrow('insufficient memory')
  expect(FakeWorker.instances).toHaveLength(0)
})

it('defers model allocation on touch devices with unknown memory until explicit approval', async () => {
  // Desktop WebKit's mobile context reports a coarse pointer but zero touch points.
  vi.stubGlobal('navigator', { maxTouchPoints: 0 })
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: true }) })
  const api = await import('./kokoro-client')
  await expect(api.prepareKokoro()).rejects.toThrow('requires confirmation')
  expect(api.getKokoroState().phase).toBe('deferred')
  expect(FakeWorker.instances).toHaveLength(0)
  const prepared = api.prepareKokoro(true)
  const worker = FakeWorker.instances[0]
  worker.emit({ type: 'ready', loadMs: 1, downloadedBytes: 1, cacheHits: 0 })
  await prepared
  api.cancelKokoro(true)
  expect(FakeWorker.instances.every(instance => instance.terminated)).toBe(true)
  expect(api.getKokoroState().phase).toBe('idle')
})

it('reset cancels preparation immediately and ignores stale worker readiness', async () => {
  const api = await import('./kokoro-client')
  const prepared = api.prepareKokoro()
  const rejected = expect(prepared).rejects.toMatchObject({ name: 'AbortError' })
  const worker = FakeWorker.instances[0]
  api.cancelKokoro()
  await rejected
  worker.emit({ type: 'ready', loadMs: 1, downloadedBytes: 1, cacheHits: 0 })
  expect(FakeWorker.instances.every(instance => instance.terminated)).toBe(true)
  expect(api.getKokoroState().phase).toBe('idle')
  expect(vi.getTimerCount()).toBe(0)
})

it('reset cancels in-flight synthesis and cannot yield late audio', async () => {
  const api = await import('./kokoro-client')
  const prepared = api.prepareKokoro(), worker = FakeWorker.instances[0]
  worker.emit({ type: 'ready', loadMs: 1, downloadedBytes: 1, cacheHits: 0 }); await prepared
  const controller = new AbortController(), chunks = api.kokoroChunks('Authorized synthetic guidance.', controller.signal)
  const first = chunks.next(); await Promise.resolve()
  const rejected = expect(first).rejects.toMatchObject({ name: 'AbortError' })
  controller.abort()
  const replacement = api.prepareKokoro()
  await rejected
  worker.emit({ type: 'chunk', id: 1, wav: pcmWave(new Float32Array(4)), last: true, synthesisMs: 1, audioSeconds: 1 })
  expect(FakeWorker.instances.slice(0, 2).every(instance => instance.terminated)).toBe(true)
  expect(FakeWorker.instances.slice(2).every(instance => !instance.terminated)).toBe(true)
  expect(api.getKokoroState().phase).toBe('loading')
  FakeWorker.instances[2].emit({ type: 'ready', loadMs: 1, downloadedBytes: 0, cacheHits: 5 })
  await replacement
  api.cancelKokoro(true)
})

it('worker failure and initialization deadline fail explicitly without another voice', async () => {
  const api = await import('./kokoro-client')
  const prepared = api.prepareKokoro(), rejected = expect(prepared).rejects.toThrow('unavailable')
  await vi.advanceTimersByTimeAsync(180001); await rejected
  expect(api.getKokoroState().phase).toBe('error')
  expect(FakeWorker.instances.every(instance => instance.terminated)).toBe(true)
  await expect(api.prepareKokoro()).rejects.toThrow('unavailable')
  expect(FakeWorker.instances).toHaveLength(2)
})

it('prepares at most one sentence ahead and releases the model to idle after the final chunk', async () => {
  const api = await import('./kokoro-client')
  const prepared = api.prepareKokoro(), worker = FakeWorker.instances[0]
  worker.emit({ type: 'ready', loadMs: 1, downloadedBytes: 0, cacheHits: 5 }); await prepared
  const chunks = api.kokoroChunks('First sentence. Second sentence.', new AbortController().signal)
  const first = chunks.next(); await Promise.resolve()
  worker.emit({ type: 'chunk', id: 1, wav: pcmWave(new Float32Array(4)), last: false, synthesisMs: 1, audioSeconds: 1 })
  expect((await first).value).toBeInstanceOf(Blob)
  expect(worker.messages).toHaveLength(3)
  worker.emit({ type: 'chunk', id: 1, wav: pcmWave(new Float32Array(4)), last: true, synthesisMs: 1, audioSeconds: 1 })
  expect((await chunks.next()).value).toBeInstanceOf(Blob)
  expect((await chunks.next()).done).toBe(true)
  expect(worker.messages).toHaveLength(3)
  expect(api.getKokoroState().phase).toBe('ready')
})
