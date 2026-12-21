/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { demoError, demoNarration, startDemo, submitDemo } from '@/work/demo/service'

const maxBodyBytes = 73_728

async function readDemoJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Missing request body')

  let size = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > maxBodyBytes) {
        await reader.cancel()
        throw new Error('Request body too large')
      }
      chunks.push(value)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } finally {
    reader.releaseLock()
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const host = request.headers.get('host')
  if (!host || !/^(?:localhost|127\.0\.0\.1):3199$/.test(host) || request.headers.get('origin') !== 'http://' + host) {
    return demoError('origin_rejected', 403)
  }
  if (['x-gemini-api-key', 'x-nomi-gemini-key', 'x-nomi-provider'].some(header => request.headers.has(header))) {
    return demoError('invalid_request', 400)
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return demoError('content_type', 415)
  }

  const { action } = await params
  if (action !== 'start' && action !== 'submit' && action !== 'audio') return demoError('not_found', 404)

  let input: unknown
  try {
    input = await readDemoJson(request)
  } catch {
    return demoError('invalid_request', 400)
  }
  if (action === 'audio') return demoNarration(input, request.headers.get('authorization'))
  return action === 'start' ? startDemo(input) : submitDemo(input, request.headers.get('authorization'))
}
