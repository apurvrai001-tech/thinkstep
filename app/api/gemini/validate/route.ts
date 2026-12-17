import { z } from 'zod'
import { generateJson, ProviderError } from '@/lib/ai/provider'
import { requestCredential } from '@/lib/server/request-credential'
import { errorResponse, json, readJson } from '@/lib/server/http'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    z.strictObject({}).parse(await readJson(request))
    const personalKey = requestCredential(request)
    const mode = personalKey ? 'personal' : 'default'
    if (process.env.THINKSTEP_FRESH_STAGING === '1') {
      return json({ ok: false, mode, reasonCode: 'provider_unavailable' }, 503)
    }
    if (!personalKey && !process.env.GEMINI_API_KEY?.trim()) {
      return json({ ok: false, mode, reasonCode: 'not_configured' }, 503)
    }

    const result = await generateJson(
      {
        system: 'Return the requested JSON with ok set to true.',
        data: {},
        schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] },
        maxOutputTokens: 256,
      },
      personalKey,
    )
    if (!z.object({ ok: z.literal(true) }).safeParse(result).success) {
      throw new ProviderError('invalid_output')
    }
    return json({ ok: true, mode, reasonCode: null })
  } catch (err) {
    if (!(err instanceof ProviderError)) return errorResponse(err)
    const mode = request.headers.get('x-nomi-provider') === 'personal' ? 'personal' : 'default'
    if (err.code === 'configuration') {
      return json({ ok: false, mode, reasonCode: 'not_configured' }, 503)
    }
    const code = ['invalid_key', 'unsupported_model', 'quota'].includes(err.code)
      ? err.code
      : 'provider_unavailable'
    return json(
      { ok: false, mode, reasonCode: code },
      code === 'quota' ? 429 : code === 'invalid_key' ? 403 : 503,
    )
  }
}
