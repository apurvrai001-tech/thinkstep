// Remove credentials left by older Nomi exports. New credentials live in React state.
export function removeGeminiKey() {
  try { window.sessionStorage.removeItem('nomi:gemini-key') } catch {}
  try { window.localStorage.removeItem('nomi:gemini-key:remembered') } catch {}
}
