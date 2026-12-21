/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { z } from 'zod'

type State = { phase: 'idle' | 'loading' | 'ready' | 'synthesizing' | 'error' | 'deferred'; progress: number }
const idle: State = { phase: 'idle', progress: 0 }
let state = idle, worker: Worker | undefined, ready: Promise<void> | undefined
let phonemeWorker: Worker | undefined
let resolveReady: (() => void) | undefined, rejectReady: ((error: Error) => void) | undefined, serial = 0
let preparationTimeout: number | undefined
let mobileLoadApproved = false
function clearPreparationTimeout() { window.clearTimeout(preparationTimeout); preparationTimeout = undefined }
const listeners = new Set<() => void>()
type Chunk = { wav: ArrayBuffer; last: boolean }
let pending: { id: number; resolve: (chunk: Chunk) => void; reject: (error: Error) => void } | undefined
const messageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('progress'), progress: z.number().min(0).max(100) }),
  z.object({ type: z.literal('ready'), loadMs: z.number().nonnegative(), downloadedBytes: z.number().nonnegative(), cacheHits: z.number().nonnegative() }),
  z.object({ type: z.literal('chunk'), id: z.number().int(), wav: z.instanceof(ArrayBuffer).refine(b => b.byteLength <= 10000000),
    last: z.boolean(), synthesisMs: z.number().nonnegative(), audioSeconds: z.number().nonnegative() }),
  z.object({ type: z.literal('error') }),
])
function update(next: State) { state = next; listeners.forEach(fn => fn()) }
export const subscribeKokoro = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const getKokoroState = () => state
export const getServerKokoroState = () => idle
const aborted = () => new DOMException('Narration cancelled', 'AbortError')
function terminateWorkers() {
  worker?.terminate(); worker = undefined
  phonemeWorker?.terminate(); phonemeWorker = undefined
}

export function cancelKokoro(releaseIdle = false) {
  if (state.phase === 'error' || state.phase === 'deferred' || (state.phase === 'ready' && !releaseIdle)) return
  clearPreparationTimeout()
  terminateWorkers()
  rejectReady?.(aborted()); rejectReady = resolveReady = undefined; ready = undefined
  pending?.reject(aborted()); pending = undefined
  update(idle)
}
function fail() {
  clearPreparationTimeout()
  terminateWorkers()
  const error = Error('On-device narration unavailable')
  rejectReady?.(error); rejectReady = resolveReady = undefined; ready = undefined
  pending?.reject(error); pending = undefined
  update({ phase: 'error', progress: 0 })
}

export function prepareKokoro(explicit = false): Promise<void> {
  if (ready) return ready
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const knownMemory = typeof memory === 'number' && memory > 0
  if (knownMemory && memory <= 2) {
    update({ phase: 'error', progress: 0 })
    return Promise.reject(Error('On-device narration unavailable: insufficient memory'))
  }
  if (explicit) mobileLoadApproved = true
  // Mobile Safari and some other handheld browsers omit deviceMemory. Do not
  // allocate a large model there until the learner explicitly requests it.
  const touchDevice = navigator.maxTouchPoints > 0 || window.matchMedia?.('(any-pointer: coarse)').matches
  if (!knownMemory && touchDevice && !mobileLoadApproved) {
    update({ phase: 'deferred', progress: 0 })
    return Promise.reject(Error('On-device narration requires confirmation'))
  }
  if (state.phase === 'error' && !explicit) return Promise.reject(Error('On-device narration unavailable'))
  ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
  // A cancelled background warmup may have no active playback awaiting it.
  void ready.catch(() => {})
  update({ phase: 'loading', progress: 0 })
  try {
    const instance = new Worker(new URL('./kokoro.worker.ts', import.meta.url))
    worker = instance
    const engine = new Worker('/nomi-engine/phoneme-worker.mjs', { type: 'module' })
    phonemeWorker = engine
    const channel = new MessageChannel()
    preparationTimeout = window.setTimeout(() => { if (worker === instance && state.phase === 'loading') fail() }, 180000)
    instance.onerror = () => { if (worker === instance) fail() }
    engine.onerror = () => { if (phonemeWorker === engine) fail() }
    instance.onmessage = event => {
      if (worker !== instance) return
      const parsed = messageSchema.safeParse(event.data)
      if (!parsed.success) { fail(); return }
      const message = parsed.data
      if (message.type === 'progress') update({ phase: 'loading', progress: message.progress })
      else if (message.type === 'ready') {
        clearPreparationTimeout()
        performance.measure('nomi-kokoro-load', { start: Math.max(0, performance.now() - message.loadMs), end: performance.now(),
          detail: { downloadedBytes: message.downloadedBytes, cacheHits: message.cacheHits } })
        update({ phase: 'ready', progress: 100 }); resolveReady?.(); resolveReady = rejectReady = undefined
      } else if (message.type === 'error') { fail() }
      else if (message.id === pending?.id) {
        performance.measure('nomi-kokoro-synthesis', { start: Math.max(0, performance.now() - message.synthesisMs), end: performance.now(),
          detail: { audioSeconds: message.audioSeconds } })
        pending.resolve(message); pending = undefined
      }
    }
    engine.postMessage({ type: 'connect' }, [channel.port1])
    instance.postMessage({ type: 'prepare' }, [channel.port2])
  } catch { fail() }
  return ready ?? Promise.reject(Error('On-device narration unavailable'))
}

export async function* kokoroChunks(text: string, signal: AbortSignal) {
  if (signal.aborted) throw aborted()
  const cancel = () => cancelKokoro()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await prepareKokoro()
    if (signal.aborted) throw aborted()
    update({ phase: 'synthesizing', progress: 100 })
    const id = ++serial
    const ask = (first: boolean) => {
      const promise = new Promise<Chunk>((resolve, reject) => {
        const timeout = window.setTimeout(fail, 60000)
        pending = { id, resolve: chunk => { window.clearTimeout(timeout); resolve(chunk) },
          reject: error => { window.clearTimeout(timeout); reject(error) } }
      })
      void promise.catch(() => {})
      worker!.postMessage(first ? { type: 'generate', id, text } : { type: 'next', id })
      return promise
    }
    let next = ask(true)
    while (true) {
      const chunk = await next
      if (signal.aborted) throw aborted()
      if (!chunk.last) next = ask(false) // At most one sentence prepared ahead of playback.
      yield new Blob([chunk.wav], { type: 'audio/wav' })
      if (chunk.last) break
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted && state.phase === 'synthesizing') update({ phase: 'ready', progress: 100 })
  }
}
