import 'server-only'
import { TutorError } from './tutor-service'

export function requestCredential(request: Request): string | undefined {
  const explicitMode = request.headers.get('x-nomi-provider')
  const key = (
    request.headers.get('x-gemini-api-key') ?? request.headers.get('x-nomi-gemini-key')
  )?.trim()

  if (explicitMode && explicitMode !== 'default' && explicitMode !== 'personal') {
    throw new TutorError('credential_selection', 400, false, 'Check the selected Gemini credential.')
  }

  const mode = explicitMode ?? (key ? 'personal' : 'default')
  if (mode === 'default' && !key) return undefined
  if (mode === 'personal' && key && key.length <= 256 && /^[!-~]+$/.test(key)) {
    const url = new URL(request.url)
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new TutorError('secure_transport', 400, false, 'A secure connection is required for a personal key.')
    }
    return key
  }

  throw new TutorError('credential_selection', 400, false, 'Check the selected Gemini credential.')
}
