import { afterEach, expect, it, vi } from 'vitest'
import { browserId } from './browser-id'

afterEach(() => vi.unstubAllGlobals())

it('creates version 4 UUIDs with secure randomness on HTTP LAN origins', () => {
  const getRandomValues = vi.fn((bytes: Uint8Array) => {
    bytes.fill(255)
    return bytes
  })
  vi.stubGlobal('crypto', { getRandomValues })
  expect(browserId()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
  expect(getRandomValues).toHaveBeenCalledOnce()
})

it('gives fresh identities for retries created as separate submissions and strokes', () => {
  const ids = Array.from({ length: 20 }, browserId)
  expect(new Set(ids).size).toBe(20)
  expect(ids.every(id => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true)
})
