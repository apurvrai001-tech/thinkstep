/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
/// <reference lib="webworker" />
import { z } from 'zod'
import { kokoroModel, kokoroRevision, kokoroSpeed, narrationSentences, pcmWave, pitchNomi } from './kokoro-audio'
import { phonemizeKokoro } from './kokoro-phonemize'
import { connectPhonemizer } from './phoneme-port'
import { AutoTokenizer, StyleTextToSpeech2Model, Tensor, env } from '@huggingface/transformers'

const scope = self as unknown as DedicatedWorkerGlobalScope
const root = `https://huggingface.co/${kokoroModel}/resolve/${kokoroRevision}/`
const hashes: Record<string, string> = {
  'onnx/model_quantized.onnx': 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478',
  'voices/af_heart.bin': 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
}
const assetSizes: Record<string, number> = {
  'onnx/model_quantized.onnx': 92361116,
  'voices/af_heart.bin': 522240,
}
const nativeFetch = globalThis.fetch.bind(globalThis)
let downloadedBytes = 0, cacheHits = 0
async function verifiedResponse(url: string, path: string) {
  let cache: Cache | undefined
  try { cache = await caches.open(`nomi-kokoro-${kokoroRevision}`) } catch { /* Private mode may deny storage. */ }
  let response = await cache?.match(url)
  const hit = Boolean(response)
  if (!response) response = await nativeFetch(url, { credentials: 'omit', signal: AbortSignal.timeout(180000) })
  if (!response.ok || !response.body) return response
  // The immutable weights have known sizes. Fill a single buffer rather
  // than retaining another model-sized collection of network chunks.
  const size = assetSizes[path]
  const fixed = size ? new Uint8Array(size) : undefined
  const reader = response.body.getReader(), chunks: Uint8Array[] = []
  let total = 0, notified = 0
  while (true) {
    const { done, value } = await reader.read(); if (done) break
    if (total + value.byteLength > (size ?? 4000000)) {
      await reader.cancel(); await cache?.delete(url); throw Error('asset_size')
    }
    if (fixed) fixed.set(value, total); else chunks.push(value)
    total += value.byteLength
    if (path.endsWith('.onnx') && performance.now() - notified > 150) {
      scope.postMessage({ type: 'progress', progress: Math.min(99, Math.floor(total / (size || 92361116) * 100)), cached: hit })
      notified = performance.now()
    }
  }
  if (size && total !== size) { await cache?.delete(url); throw Error('asset_size') }
  const bytes = fixed ?? new Uint8Array(total); let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  if (hashes[path]) {
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('')
    if (digest !== hashes[path]) { await cache?.delete(url); throw Error('asset_integrity') }
  }
  if (hit) cacheHits++; else downloadedBytes += total
  const verified = new Response(bytes.buffer, { headers: { 'Content-Type': 'application/octet-stream' } })
  if (!hit) try { await cache?.put(url, verified.clone()) } catch { /* Continue without persistent caching. */ }
  return verified
}
// Transformers requests immutable model files through this worker-local adapter.
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (url.startsWith(root)) return verifiedResponse(url, url.slice(root.length).split('?')[0])
  return nativeFetch(input, init)
}
env.allowLocalModels = false
env.useBrowserCache = false
env.backends.onnx.wasm!.numThreads = 1
env.backends.onnx.wasm!.proxy = false

let synthesize: ((text: string) => Promise<Float32Array>) | undefined
let job: { id: number; sentences: string[]; index: number } | undefined
let busy = false
const requestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('prepare') }),
  z.object({ type: z.literal('generate'), id: z.number().int().positive(), text: z.string().trim().min(1).max(6000) }),
  z.object({ type: z.literal('next'), id: z.number().int().positive() }),
])
scope.onmessage = async event => {
  const parsed = requestSchema.safeParse(event.data)
  if (!parsed.success || busy) { scope.postMessage({ type: 'error' }); return }
  busy = true
  try {
    const request = parsed.data
    if (request.type === 'prepare') {
      const began = performance.now()
      if (event.ports.length !== 1) throw Error('missing_phonemizer')
      const phonemize = await connectPhonemizer(event.ports[0])
      const voice = new Float32Array(await (await verifiedResponse(root + 'voices/af_heart.bin', 'voices/af_heart.bin')).arrayBuffer())
      const [model, tokenizer] = await Promise.all([
        StyleTextToSpeech2Model.from_pretrained(kokoroModel, { dtype: 'q8', device: 'wasm', revision: kokoroRevision }),
        AutoTokenizer.from_pretrained(kokoroModel, { revision: kokoroRevision }),
      ])
      // Same normalized IPA, tokenizer and Heart style indexing as Kokoro JS 1.2.1.
      synthesize = async text => {
        const phonemes = await phonemizeKokoro(text, phonemize)
        const { input_ids: input } = tokenizer(phonemes, { truncation: true })
        const at = 256 * Math.min(Math.max(Number(input.dims.at(-1)) - 2, 0), 509)
        const result = await model({ input_ids: input, style: new Tensor('float32', voice.slice(at, at + 256), [1, 256]),
          speed: new Tensor('float32', [kokoroSpeed], [1]) })
        return result.waveform.data as Float32Array
      }
      scope.postMessage({ type: 'ready', loadMs: performance.now() - began, downloadedBytes, cacheHits })
      return
    }
    if (!synthesize) throw Error('not_ready')
    if (request.type === 'generate') job = { id: request.id, sentences: narrationSentences(request.text), index: 0 }
    if (!job || job.id !== request.id || job.index >= job.sentences.length) throw Error('invalid_job')
    const began = performance.now()
    const audio = await synthesize(job.sentences[job.index++])
    const samples = pitchNomi(audio), wav = pcmWave(samples)
    const last = job.index === job.sentences.length
    scope.postMessage({ type: 'chunk', id: job.id, wav, last, synthesisMs: performance.now() - began, audioSeconds: samples.length / 24000 }, [wav])
    if (last) job = undefined
  } catch {
    job = undefined
    scope.postMessage({ type: 'error' }) // Never log text, raw provider data or error details.
  } finally { busy = false }
}
