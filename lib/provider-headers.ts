export type CredentialMode = 'default' | 'personal'

export function providerHeaders(mode: CredentialMode, key?: string): Record<string, string> {
  if (mode === 'personal' && key?.trim()) {
    return { 'x-nomi-provider': 'personal', 'x-gemini-api-key': key.trim() }
  }
  return { 'x-nomi-provider': 'default' }
}
