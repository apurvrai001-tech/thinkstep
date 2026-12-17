import { readJson, errorResponse } from '@/lib/server/http'
import { hostedDemo } from '@/work/demo/hosted'
import { demoError } from '@/work/demo/service'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  if (!request.headers.get('origin')) return demoError('origin_rejected', 403)
  if (['x-gemini-api-key', 'x-nomi-gemini-key', 'x-nomi-provider'].some(header => request.headers.has(header))) {
    return demoError('invalid_request', 400)
  }
  try {
    const { action } = await params
    return await hostedDemo(action, await readJson(request), request.headers.get('authorization'))
  } catch (error) {
    return errorResponse(error)
  }
}
