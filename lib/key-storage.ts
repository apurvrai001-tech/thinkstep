/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
// Remove credentials left by older Nomi exports. New credentials live in React state.
export function removeGeminiKey() {
  try { window.sessionStorage.removeItem('nomi:gemini-key') } catch {}
  try { window.localStorage.removeItem('nomi:gemini-key:remembered') } catch {}
}
